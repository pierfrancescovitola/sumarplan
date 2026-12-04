/**
 * Persisting extracted courses: validation → dedupe → conflict check → versioned upsert →
 * evidence → parent notifications. Modules 2 + 5. ACC-1..ACC-9, AV-4
 */
import { and, eq, inArray, ne } from "drizzle-orm";
import { getDb, schema, type DB } from "@/db";
import { config } from "@/lib/config";
import {
  validateExtractedCourse,
  dedupeKey,
  findProbableDuplicates,
  compareSessions,
  deriveDataStatus,
  type Issue,
} from "@/lib/validation/checks";
import type { ExtractedCourse, ExtractedSession } from "@/lib/validation/schema";
import { notify } from "@/lib/notifications";
import { AVAILABILITY } from "@/lib/domain/status";
import type { SourceRow } from "./types";

export type PersistStats = {
  created: number;
  updated: number;
  unchanged: number;
  rejected: number;
  flagged: number;
  sessionsUpserted: number;
  notificationsSent: number;
  /** Per extracted record: what validation kept, dropped or rejected (for extraction logs / AI view). */
  validations: { sourceUrl: string; name: string; ok: boolean; droppedFields: string[]; issues: Issue[]; evidenceFields: number }[];
};

const TRACKED_COURSE_FIELDS = [
  "name", "description", "category", "municipality", "venue", "address", "ageMin", "ageMax",
  "birthYearMin", "birthYearMax", "gradeMin", "gradeMax", "eligibilityText", "registrationUrl",
  "registrationUrlKind", "season", "cancelled",
] as const;
const TRACKED_SESSION_FIELDS = [
  "label", "startDate", "endDate", "weekdays", "startTime", "endTime", "priceIsk", "priceNotes",
  "registrationOpensAt", "registrationDeadline", "availability", "capacityRemaining", "registrationUrl",
] as const;

function slugify(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/þ/g, "th")
    .replace(/ð/g, "d")
    .replace(/æ/g, "ae")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function norm(v: unknown): unknown {
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v)) return JSON.stringify(v);
  return v ?? null;
}

function diff<T extends Record<string, unknown>>(before: T, after: Partial<T>, fields: readonly string[]) {
  const b: Record<string, unknown> = {};
  const a: Record<string, unknown> = {};
  for (const f of fields) {
    if (!(f in after)) continue;
    if (norm(before[f]) !== norm(after[f as keyof T])) {
      b[f] = norm(before[f]);
      a[f] = norm(after[f as keyof T]);
    }
  }
  return Object.keys(a).length ? { before: b, after: a } : null;
}

export async function openReview(
  db: DB,
  item: Omit<typeof schema.reviewItems.$inferInsert, "id" | "state" | "createdAt">,
) {
  await db.insert(schema.reviewItems).values(item).onConflictDoNothing({ target: schema.reviewItems.dedupeKey });
}

export async function persistCourses(
  courses: ExtractedCourse[],
  source: SourceRow,
  ctx: { jobRunId: number | null; sourceTexts?: Record<string, string>; now?: Date },
): Promise<PersistStats> {
  const db = await getDb();
  const now = ctx.now ?? new Date();
  const stats: PersistStats = { created: 0, updated: 0, unchanged: 0, rejected: 0, flagged: 0, sessionsUpserted: 0, notificationsSent: 0, validations: [] };

  for (const raw of courses) {
    const sourceText = ctx.sourceTexts?.[raw.sourceUrl];
    const v = validateExtractedCourse(raw, { sourceText, season: config.planningSeason, now });
    stats.validations.push({
      sourceUrl: raw.sourceUrl,
      name: raw.name,
      ok: v.ok,
      droppedFields: v.droppedFields,
      issues: v.issues,
      evidenceFields: v.course ? Object.keys(v.course.evidence).length : 0,
    });
    if (!v.ok || !v.course) {
      stats.rejected++;
      await openReview(db, {
        kind: "validation_error",
        title: `Rejected extraction: "${raw.name ?? "unnamed"}" from ${source.name}`,
        details: { sourceUrl: raw.sourceUrl, issues: v.issues, raw: raw as unknown as Record<string, unknown> },
        dedupeKey: `validation:${raw.externalKey}:${now.toISOString().slice(0, 10)}`,
      });
      continue;
    }
    const c = v.course;
    const warnings = v.issues.filter((i) => i.severity === "warning");

    // ---- provider
    const slug = slugify(c.providerName);
    let [provider] = await db.select().from(schema.providers).where(eq(schema.providers.slug, slug)).limit(1);
    if (!provider) {
      [provider] = await db
        .insert(schema.providers)
        .values({ name: c.providerName, slug, website: c.providerWebsite, municipality: c.municipality })
        .returning();
    }

    // ---- identity & duplicates (ACC-4)
    const key = dedupeKey({ providerName: c.providerName, name: c.name, season: c.season });
    const [existing] = await db.select().from(schema.courses).where(eq(schema.courses.dedupeKey, key)).limit(1);
    let duplicateOf: number | null = null;
    if (!existing) {
      const sameProvider = await db.select().from(schema.courses).where(and(eq(schema.courses.providerId, provider.id)));
      if (sameProvider.length) {
        const otherSessions = await db
          .select({ courseId: schema.sessions.courseId, startDate: schema.sessions.startDate, endDate: schema.sessions.endDate, startTime: schema.sessions.startTime, endTime: schema.sessions.endTime })
          .from(schema.sessions)
          .where(inArray(schema.sessions.courseId, sameProvider.map((x) => x.id)));
        const elig = (x: { ageMin: number | null; ageMax: number | null; birthYearMin: number | null; birthYearMax: number | null; gradeMin: number | null; gradeMax: number | null }) =>
          [x.ageMin, x.ageMax, x.birthYearMin, x.birthYearMax, x.gradeMin, x.gradeMax];
        const dups = findProbableDuplicates(
          { id: -1, providerName: c.providerName, name: c.name, season: c.season, venue: c.venue, eligibility: elig(c), sessionDates: c.sessions },
          sameProvider.map((o) => ({
            id: o.id,
            name: o.name,
            season: o.season,
            venue: o.venue,
            eligibility: elig(o),
            providerName: c.providerName,
            sessionDates: otherSessions.filter((s) => s.courseId === o.id),
          })),
        );
        if (dups.length) {
          // Only near-certain duplicates are hidden automatically; others stay visible and are flagged.
          if (dups[0].strong) duplicateOf = dups[0].id;
          stats.flagged++;
          await openReview(db, {
            kind: "duplicate",
            entity: "course",
            entityId: dups[0].id,
            title: `Possible duplicate of course #${dups[0].id}: "${c.name}"`,
            details: { incoming: c.name, sourceUrl: c.sourceUrl, similarity: dups[0].similarity, from: source.name, hiddenAutomatically: dups[0].strong },
            dedupeKey: `dup:${key}:${dups[0].id}`,
          });
        }
      }
    }

    // ---- cross-source conflicts (ACC-6): another authoritative source owns this course
    const otherSource = existing && existing.sourceId != null && existing.sourceId !== source.id;
    const hasLowConfidence = Object.values(c.evidence).some((e) => e.confidence < 0.6) || (c.method === "ai" && !sourceText);
    const openIssues = warnings.length > 0 || hasLowConfidence;

    const values = {
      providerId: provider.id,
      sourceId: otherSource ? existing!.sourceId : source.id,
      name: c.name,
      nameEn: c.nameEn,
      description: c.description,
      category: c.category,
      municipality: c.municipality,
      venue: c.venue,
      address: c.address,
      lat: c.lat,
      lng: c.lng,
      ageMin: c.ageMin,
      ageMax: c.ageMax,
      birthYearMin: c.birthYearMin,
      birthYearMax: c.birthYearMax,
      gradeMin: c.gradeMin,
      gradeMax: c.gradeMax,
      eligibilityText: c.eligibilityText,
      registrationUrl: c.registrationUrl,
      registrationUrlKind: c.registrationUrlKind,
      sourceUrl: c.sourceUrl,
      season: c.season,
      cancelled: c.cancelled,
      dedupeKey: key,
      duplicateOf,
      stale: false,
      lastVerifiedAt: now,
      updatedAt: now,
    };
    const schedulable = c.sessions.some((s) => s.startDate && s.endDate && s.startTime && s.endTime);
    const dataStatus = deriveDataStatus({
      method: c.method,
      season: c.season,
      planningSeason: config.planningSeason,
      hasOpenIssues: openIssues,
      hasSchedulableSession: schedulable,
      lastVerifiedAt: now,
      now,
      staleAfterHours: config.freshness.staleAfterHours,
    });

    let courseId: number;
    if (!existing) {
      const [row] = await db.insert(schema.courses).values({ ...values, dataStatus }).returning();
      courseId = row.id;
      stats.created++;
      await db.insert(schema.recordVersions).values({ entity: "course", entityId: courseId, jobRunId: ctx.jobRunId, reason: `created from ${source.name}`, before: null, after: values as unknown as Record<string, unknown> });
    } else {
      courseId = existing.id;
      // Don't let a non-owning source silently overwrite: only fill fields the owner left empty.
      const effective = otherSource
        ? Object.fromEntries(Object.entries(values).filter(([k, val]) => {
            const cur = (existing as Record<string, unknown>)[k];
            return cur == null && val != null;
          }))
        : values;
      if (otherSource) {
        const conflicts = TRACKED_COURSE_FIELDS.filter((f) => {
          const cur = (existing as Record<string, unknown>)[f];
          const inc = (values as Record<string, unknown>)[f];
          return cur != null && inc != null && norm(cur) !== norm(inc);
        });
        if (conflicts.length) {
          stats.flagged++;
          await openReview(db, {
            kind: "conflict",
            entity: "course",
            entityId: courseId,
            title: `Sources disagree on "${c.name}" (${conflicts.join(", ")})`,
            details: Object.fromEntries(conflicts.map((f) => [f, { stored: norm((existing as Record<string, unknown>)[f]), [source.name]: norm((values as Record<string, unknown>)[f]) }])),
            dedupeKey: `conflict:course:${courseId}:${conflicts.join(",")}:${source.id}`,
          });
        }
      }
      const d = diff(existing as Record<string, unknown>, effective, TRACKED_COURSE_FIELDS);
      await db.update(schema.courses).set({ ...effective, dataStatus, lastVerifiedAt: now, stale: false, updatedAt: now }).where(eq(schema.courses.id, courseId));
      if (d) {
        stats.updated++;
        await db.insert(schema.recordVersions).values({ entity: "course", entityId: courseId, jobRunId: ctx.jobRunId, reason: `updated from ${source.name}`, before: d.before, after: d.after });
        if ("cancelled" in d.after && d.after.cancelled === true) {
          stats.notificationsSent += await notifyCourseParents(db, courseId, "course_cancelled", `"${c.name}" has been cancelled`, "The provider lists this course as cancelled. It stays in your calendar until you remove it.");
        }
      } else stats.unchanged++;
    }

    // ---- evidence (ACC-1): replace evidence for fields we just observed
    await writeEvidence(db, "course", courseId, c, now, (path) => !path.startsWith("sessions."));

    // ---- sessions
    const existingSessions = await db.select().from(schema.sessions).where(eq(schema.sessions.courseId, courseId));
    const seenKeys = new Set<string>();
    for (let i = 0; i < c.sessions.length; i++) {
      const s = c.sessions[i];
      seenKeys.add(s.externalKey);
      const sv = sessionValues(s, now);
      const prev = existingSessions.find((x) => x.externalKey === s.externalKey);
      let sessionId: number;
      if (!prev) {
        const [row] = await db.insert(schema.sessions).values({ courseId, externalKey: s.externalKey, ...sv }).returning();
        sessionId = row.id;
        await db.insert(schema.recordVersions).values({ entity: "session", entityId: sessionId, jobRunId: ctx.jobRunId, reason: "created", before: null, after: sv as unknown as Record<string, unknown> });
      } else {
        sessionId = prev.id;
        if (otherSource) {
          const conflicts = compareSessions(prev as Record<string, unknown>, sv as Record<string, unknown>);
          if (conflicts.length) {
            stats.flagged++;
            await openReview(db, {
              kind: "conflict",
              entity: "session",
              entityId: sessionId,
              title: `Sources disagree on a session of "${c.name}"`,
              details: { conflicts, from: source.name },
              dedupeKey: `conflict:session:${sessionId}:${source.id}:${conflicts.map((x) => x.field).join(",")}`,
            });
            continue; // keep the owner's values until an admin decides
          }
        }
        const d = diff(prev as Record<string, unknown>, sv, TRACKED_SESSION_FIELDS);
        await db.update(schema.sessions).set({ ...sv, updatedAt: now }).where(eq(schema.sessions.id, sessionId));
        if (d) {
          await db.insert(schema.recordVersions).values({ entity: "session", entityId: sessionId, jobRunId: ctx.jobRunId, reason: `updated from ${source.name}`, before: d.before, after: d.after });
          stats.notificationsSent += await notifySessionChange(db, sessionId, c.name, d.before, d.after);
        }
      }
      stats.sessionsUpserted++;
      await writeEvidence(db, "session", sessionId, c, now, (path) => path.startsWith(`sessions.${i}.`), `sessions.${i}.`);
    }
    // Sessions no longer listed by their source are NOT deleted – flagged for review instead.
    for (const gone of existingSessions.filter((x) => !seenKeys.has(x.externalKey))) {
      if (otherSource) continue;
      await openReview(db, {
        kind: "conflict",
        entity: "session",
        entityId: gone.id,
        title: `Session no longer listed: "${c.name}" ${gone.label ?? gone.startDate ?? ""}`,
        details: { sourceUrl: c.sourceUrl, note: "The source no longer lists this session. It may have been removed or cancelled." },
        dedupeKey: `gone:${gone.id}`,
      });
    }

    // ---- review flags for uncertain information (ACC-8)
    if (warnings.length || hasLowConfidence || v.droppedFields.length) {
      stats.flagged++;
      await openReview(db, {
        kind: "low_confidence",
        entity: "course",
        entityId: courseId,
        title: `Check extracted information: "${c.name}"`,
        details: {
          sourceUrl: c.sourceUrl,
          method: c.method,
          warnings: warnings as Issue[],
          droppedFields: v.droppedFields,
          pdfOrNoText: c.method === "ai" && !sourceText,
        },
        dedupeKey: `lowconf:${courseId}:${now.toISOString().slice(0, 10)}`,
      });
    }
  }
  return stats;
}

function sessionValues(s: ExtractedSession, now: Date) {
  return {
    label: s.label,
    startDate: s.startDate,
    endDate: s.endDate,
    weekdays: s.weekdays,
    startTime: s.startTime,
    endTime: s.endTime,
    priceIsk: s.priceIsk,
    priceNotes: s.priceNotes,
    registrationOpensAt: s.registrationOpensAt ? new Date(s.registrationOpensAt) : null,
    registrationDeadline: s.registrationDeadline ? new Date(s.registrationDeadline) : null,
    availability: s.availability,
    capacityRemaining: s.capacityRemaining,
    registrationUrl: s.registrationUrl ?? null,
    availabilityCheckedAt: now,
    lastVerifiedAt: now,
  };
}

async function writeEvidence(
  db: DB,
  entity: "course" | "session",
  entityId: number,
  c: ExtractedCourse,
  now: Date,
  match: (path: string) => boolean,
  stripPrefix = "",
) {
  const entries = Object.entries(c.evidence).filter(([p]) => match(p));
  if (!entries.length) return;
  const fields = entries.map(([p]) => p.slice(stripPrefix.length));
  await db
    .delete(schema.fieldEvidence)
    .where(and(eq(schema.fieldEvidence.entity, entity), eq(schema.fieldEvidence.entityId, entityId), inArray(schema.fieldEvidence.field, fields)));
  await db.insert(schema.fieldEvidence).values(
    entries.map(([p, e]) => {
      const field = p.slice(stripPrefix.length);
      const holder = entity === "course" ? (c as Record<string, unknown>) : (c.sessions[Number(stripPrefix.split(".")[1])] as Record<string, unknown>);
      return {
        entity,
        entityId,
        field,
        value: holder[field] == null ? null : String(holder[field]),
        snippet: e.snippet,
        sourceUrl: e.sourceUrl ?? c.sourceUrl,
        method: c.method === "manual" ? ("manual" as const) : c.method,
        confidence: e.confidence,
        observedAt: now,
      };
    }),
  );
}

/** Notify every household with a child that planned/registered/waitlisted/interested in this session. AV-4 */
async function notifySessionChange(
  db: DB,
  sessionId: number,
  courseName: string,
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): Promise<number> {
  const watchers = await db
    .select({ childId: schema.childSessions.childId, status: schema.childSessions.status, householdId: schema.children.householdId, nickname: schema.children.nickname })
    .from(schema.childSessions)
    .innerJoin(schema.children, eq(schema.children.id, schema.childSessions.childId))
    .where(and(eq(schema.childSessions.sessionId, sessionId), ne(schema.childSessions.status, "not_interested")));
  let sent = 0;
  const [sess] = await db.select({ courseId: schema.sessions.courseId }).from(schema.sessions).where(eq(schema.sessions.id, sessionId));
  const link = sess ? `/courses/${sess.courseId}` : null;
  for (const w of watchers) {
    const changedFields = Object.keys(after);
    if ("availability" in after) {
      const from = before.availability as keyof typeof AVAILABILITY;
      const to = after.availability as keyof typeof AVAILABILITY;
      if (to === "cancelled") {
        if (await notify({ householdId: w.householdId, childId: w.childId, kind: "course_cancelled", title: `${courseName} was cancelled`, body: `The provider now lists this session as cancelled. It remains in ${w.nickname}'s calendar until you remove it.`, link, dedupeKey: `cancel:${sessionId}:${w.childId}` }, db)) sent++;
        continue;
      }
      if ((from === "sold_out" || from === "waitlist") && (to === "open" || to === "limited") && (w.status === "waitlisted" || w.status === "interested")) {
        if (await notify({ householdId: w.householdId, childId: w.childId, kind: "spot_available", title: `Spots may be available: ${courseName}`, body: `The provider now reports "${AVAILABILITY[to].label}" (was "${AVAILABILITY[from].label}"). Availability can change quickly – check the registration page.`, link, dedupeKey: `spot:${sessionId}:${w.childId}:${new Date().toISOString().slice(0, 13)}` }, db)) sent++;
        continue;
      }
    }
    const important = changedFields.filter((f) => ["startDate", "endDate", "startTime", "endTime", "priceIsk", "weekdays"].includes(f));
    if (important.length && (w.status === "registered" || w.status === "planned" || w.status === "waitlisted")) {
      const desc = important.map((f) => `${f}: ${before[f] ?? "—"} → ${after[f] ?? "—"}`).join("; ");
      if (await notify({ householdId: w.householdId, childId: w.childId, kind: "course_changed", title: `${courseName} has changed`, body: `The provider updated: ${desc}. Nothing was changed in ${w.nickname}'s calendar – please review.`, link, dedupeKey: `change:${sessionId}:${w.childId}:${JSON.stringify(after)}` }, db)) sent++;
    }
  }
  return sent;
}

async function notifyCourseParents(db: DB, courseId: number, kind: "course_cancelled", title: string, body: string): Promise<number> {
  const rows = await db
    .selectDistinct({ householdId: schema.children.householdId, childId: schema.children.id })
    .from(schema.childSessions)
    .innerJoin(schema.sessions, eq(schema.sessions.id, schema.childSessions.sessionId))
    .innerJoin(schema.children, eq(schema.children.id, schema.childSessions.childId))
    .where(and(eq(schema.sessions.courseId, courseId), ne(schema.childSessions.status, "not_interested")));
  let sent = 0;
  for (const r of rows) {
    if (await notify({ householdId: r.householdId, childId: r.childId, kind, title, body, link: `/courses/${courseId}`, dedupeKey: `coursecancel:${courseId}:${r.childId}` }, db)) sent++;
  }
  return sent;
}

/** Apply a monitored change to one session (e.g. availability), with version history and parent alerts. */
export async function applySessionUpdate(
  sessionId: number,
  updates: Partial<typeof schema.sessions.$inferInsert>,
  reason: string,
  jobRunId: number | null,
  evidence?: { field: string; snippet: string; sourceUrl: string },
): Promise<{ changed: boolean; notificationsSent: number }> {
  const db = await getDb();
  const [prev] = await db.select().from(schema.sessions).where(eq(schema.sessions.id, sessionId));
  if (!prev) return { changed: false, notificationsSent: 0 };
  const now = new Date();
  await db.update(schema.sessions).set({ ...updates, availabilityCheckedAt: now, updatedAt: now }).where(eq(schema.sessions.id, sessionId));
  const d = diff(prev as Record<string, unknown>, updates as Record<string, unknown>, TRACKED_SESSION_FIELDS);
  if (evidence) {
    await db.delete(schema.fieldEvidence).where(and(eq(schema.fieldEvidence.entity, "session"), eq(schema.fieldEvidence.entityId, sessionId), eq(schema.fieldEvidence.field, evidence.field)));
    await db.insert(schema.fieldEvidence).values({ entity: "session", entityId: sessionId, field: evidence.field, value: String((updates as Record<string, unknown>)[evidence.field] ?? ""), snippet: evidence.snippet, sourceUrl: evidence.sourceUrl, method: "structured", confidence: 1, observedAt: now });
  }
  if (!d) return { changed: false, notificationsSent: 0 };
  await db.insert(schema.recordVersions).values({ entity: "session", entityId: sessionId, jobRunId, reason, before: d.before, after: d.after });
  const [course] = await db.select({ name: schema.courses.name }).from(schema.courses).where(eq(schema.courses.id, prev.courseId));
  const sent = await notifySessionChange(db, sessionId, course?.name ?? "A course", d.before, d.after);
  return { changed: true, notificationsSent: sent };
}

/** Re-confirm courses whose source page was fetched but unchanged. */
export async function reconfirmUnchanged(urls: string[], now = new Date()): Promise<number> {
  if (!urls.length) return 0;
  const db = await getDb();
  const rows = await db
    .update(schema.courses)
    .set({ lastVerifiedAt: now, stale: false })
    .where(inArray(schema.courses.sourceUrl, urls))
    .returning({ id: schema.courses.id });
  if (rows.length) {
    await db
      .update(schema.sessions)
      .set({ lastVerifiedAt: now })
      .where(inArray(schema.sessions.courseId, rows.map((r) => r.id)));
  }
  return rows.length;
}

/** ACC-9: the source failed – keep the last known data, but mark it stale. */
export async function markSourceStale(sourceId: number): Promise<number> {
  const db = await getDb();
  const rows = await db
    .update(schema.courses)
    .set({ stale: true })
    .where(and(eq(schema.courses.sourceId, sourceId), ne(schema.courses.dataStatus, "demo")))
    .returning({ id: schema.courses.id });
  return rows.length;
}
