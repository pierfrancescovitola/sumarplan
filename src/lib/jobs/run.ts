/**
 * Background jobs (Module 7). Every run is recorded in job_runs with honest status:
 * "skipped" when there was nothing it could actually do (e.g. no source publishes availability),
 * never "success" for work that did not happen. JOB-6, JOB-7
 */
import { and, desc, eq, gte, inArray, lt, lte, notInArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { config, type JobKey } from "@/lib/config";
import { getAdapter } from "@/lib/ingestion/registry";
import { persistCourses, reconfirmUnchanged, markSourceStale, openReview, applySessionUpdate } from "@/lib/ingestion/persist";
import { checkAblerProduct, isAblerProductUrl } from "@/lib/ingestion/adapters/abler";
import { closeBrowser } from "@/lib/ingestion/browser";
import { liveText } from "@/lib/ingestion/adapters/curated";
import { normaliseForMatch } from "@/lib/validation/checks";
import { markExtracted } from "@/lib/ingestion/http";
import type { AdapterContext, AdapterOutcome, SourceRow } from "@/lib/ingestion/types";
import { aiAvailable, describeAiError } from "@/lib/ai/client";
import { discoverWithWebSearch } from "@/lib/ai/discover";
import { notify } from "@/lib/notifications";
import { buildOptimizerInput } from "@/lib/planner/load";
import { generatePlan } from "@/lib/optimizer/solver";
import { mondayOf } from "@/lib/domain/dates";

export type JobResult = {
  status: "success" | "partial" | "failed" | "skipped";
  message: string;
  stats: Record<string, number | string | undefined>;
};

type Handler = (ctx: { jobRunId: number; params: Record<string, unknown>; log: (m: string) => void }) => Promise<JobResult>;

const INACTIVE_SOURCE_STATUSES = ["not_integrated", "disabled"] as const;

async function activeSources(): Promise<SourceRow[]> {
  const db = await getDb();
  return db
    .select()
    .from(schema.sources)
    .where(and(eq(schema.sources.enabled, true), notInArray(schema.sources.status, [...INACTIVE_SOURCE_STATUSES])));
}

async function refreshSource(source: SourceRow, jobRunId: number, force: boolean, log: (m: string) => void) {
  const db = await getDb();
  const adapter = getAdapter(source.adapter);
  if (!adapter) throw new Error(`No adapter "${source.adapter}"`);
  const actx: AdapterContext = {
    source,
    jobRunId,
    planningSeason: config.planningSeason,
    force,
    aiBudget: { remaining: config.ai.maxExtractionsPerRun },
    log: (m) => log(`[${source.key}] ${m}`),
  };
  const now = new Date();
  try {
    const out: AdapterOutcome = await adapter.refresh(actx);
    const stats = await persistCourses(out.courses, source, { jobRunId, sourceTexts: out.sourceTexts, now });
    for (const p of out.processed ?? []) await markExtracted(p.url, p.hash);
    const reconfirmed = await reconfirmUnchanged(out.unchangedUrls, now);
    await writeExtractionLogs(source, jobRunId, out, stats);
    for (const pc of out.pageChecks ?? []) {
      if (pc.stillPresent < pc.quotes) {
        await openReview(db, {
          kind: "source_changed",
          entity: "source",
          entityId: source.id,
          title: `Page changed since curation: ${pc.url}`,
          details: { url: pc.url, quotesStillPresent: pc.stillPresent, quotesTotal: pc.quotes, snapshotDate: pc.snapshotDate, hint: "The page may now describe a new season – consider sending it to AI extraction." },
          dedupeKey: `srcchanged:${pc.url}:${pc.stillPresent}/${pc.quotes}`,
        });
      }
    }
    await db
      .update(schema.sources)
      .set({
        lastFetchedAt: now,
        lastSuccessAt: now,
        lastError: out.warnings.length ? out.warnings.join("\n").slice(0, 4000) : null,
        consecutiveFailures: 0,
        status: out.warnings.length ? "degraded" : "active",
      })
      .where(eq(schema.sources.id, source.id));
    for (const w of out.warnings) log(`[${source.key}] warning: ${w}`);
    return { ok: true as const, stats, reconfirmed, warnings: out.warnings.length };
  } catch (e) {
    const msg = describeAiError(e);
    const staleCount = await markSourceStale(source.id);
    await db
      .update(schema.sources)
      .set({
        lastFetchedAt: now,
        lastError: msg.slice(0, 4000),
        consecutiveFailures: source.consecutiveFailures + 1,
        status: "failing",
      })
      .where(eq(schema.sources.id, source.id));
    await openReview(db, {
      kind: "extraction_error",
      entity: "source",
      entityId: source.id,
      title: `Refresh failed: ${source.name}`,
      details: { error: msg, consecutiveFailures: source.consecutiveFailures + 1, coursesMarkedStale: staleCount },
      dedupeKey: `fetchfail:${source.id}:${now.toISOString().slice(0, 10)}`,
    });
    log(`[${source.key}] FAILED: ${msg} – kept last known data, marked ${staleCount} course(s) stale`);
    return { ok: false as const, error: msg, staleCount };
  }
}

/** One extraction log per processed page, merged with what validation kept or dropped. */
async function writeExtractionLogs(source: SourceRow, jobRunId: number, out: AdapterOutcome, stats: Awaited<ReturnType<typeof persistCourses>>) {
  const db = await getDb();
  const records = [...(out.extractions ?? [])];
  // Curated/structured adapters that don't report extraction records: one record per source URL.
  const reported = new Set(records.map((r) => r.url));
  const byUrl = new Map<string, typeof out.courses>();
  for (const c of out.courses) byUrl.set(c.sourceUrl, [...(byUrl.get(c.sourceUrl) ?? []), c]);
  for (const [url, cs] of byUrl) {
    if (reported.has(url)) continue;
    records.push({ url, method: cs[0].method === "manual" ? "manual" : cs[0].method === "ai" ? "ai" : "structured", status: "ok", coursesFound: cs.length, sessionsFound: cs.reduce((a, c) => a + c.sessions.length, 0), sourceExcerpt: out.sourceTexts?.[url]?.slice(0, 20_000) ?? null, rawOutput: cs });
  }
  for (const r of records) {
    const vals = stats.validations.filter((v) => v.sourceUrl === r.url);
    const validation = vals.length
      ? {
          records: vals.length,
          accepted: vals.filter((v) => v.ok).length,
          rejected: vals.filter((v) => !v.ok).length,
          droppedFields: vals.reduce((a, v) => a + v.droppedFields.length, 0),
          evidenceFields: vals.reduce((a, v) => a + v.evidenceFields, 0),
          details: vals.map((v) => ({ name: v.name, ok: v.ok, dropped: v.droppedFields, issues: v.issues })),
        }
      : undefined;
    await db.insert(schema.extractionLogs).values({
      jobRunId,
      sourceId: source.id,
      url: r.url,
      method: r.method,
      model: r.model ?? null,
      status: r.status === "ok" && validation && validation.accepted === 0 && validation.records > 0 ? "validation_failed" : r.status,
      coursesFound: r.coursesFound ?? null,
      sessionsFound: r.sessionsFound ?? null,
      inputTokens: r.inputTokens ?? null,
      outputTokens: r.outputTokens ?? null,
      costUsd: r.costUsd ?? null,
      durationMs: r.durationMs ?? null,
      contentHash: r.contentHash ?? null,
      sourceExcerpt: r.sourceExcerpt ?? null,
      rawOutput: r.rawOutput ?? null,
      validation: validation ?? null,
      error: r.error ?? null,
    });
  }
}

const handlers: Record<JobKey, Handler> = {
  async refresh_known({ jobRunId, log }) {
    const sources = (await activeSources()).filter((s) => getAdapter(s.adapter));
    if (!sources.length) return { status: "skipped", message: "No active, integrated sources.", stats: {} };
    const totals: Record<string, number> = { sources: sources.length, ok: 0, failed: 0, created: 0, updated: 0, unchanged: 0, rejected: 0, flagged: 0, reconfirmed: 0, notifications: 0 };
    for (const s of sources) {
      const r = await refreshSource(s, jobRunId, false, log);
      if (r.ok) {
        totals.ok++;
        totals.created += r.stats.created;
        totals.updated += r.stats.updated;
        totals.unchanged += r.stats.unchanged;
        totals.rejected += r.stats.rejected;
        totals.flagged += r.stats.flagged;
        totals.notifications += r.stats.notificationsSent;
        totals.reconfirmed += r.reconfirmed;
      } else totals.failed++;
    }
    const status = totals.failed === 0 ? "success" : totals.ok === 0 ? "failed" : "partial";
    return { status, message: `${totals.ok}/${totals.sources} sources refreshed`, stats: totals };
  },

  async check_availability({ jobRunId, log }) {
    const db = await getDb();
    const now = new Date();
    // 1) staleness audit (ACC-9): verified data that has not been re-confirmed recently
    const cutoff = new Date(now.getTime() - config.freshness.staleAfterHours * 3600_000);
    const demoted = await db
      .update(schema.courses)
      .set({ dataStatus: "unverified", stale: true })
      .where(and(eq(schema.courses.dataStatus, "verified"), lt(schema.courses.lastVerifiedAt, cutoff)))
      .returning({ id: schema.courses.id });
    if (demoted.length) log(`Marked ${demoted.length} listing(s) stale/unverified (not re-confirmed in ${config.freshness.staleAfterHours} h).`);

    // 2) live availability – sessions of the upcoming season whose registration page is an Abler
    //    product page (rendered with a headless browser). Other sources do not publish availability.
    const rows = await db
      .select({ s: schema.sessions, c: schema.courses })
      .from(schema.sessions)
      .innerJoin(schema.courses, eq(schema.courses.id, schema.sessions.courseId))
      .where(and(eq(schema.courses.season, config.planningSeason), notInArray(schema.courses.dataStatus, ["historical", "demo"])));
    const targets = rows
      .map(({ s, c }) => ({ s, c, url: isAblerProductUrl(s.registrationUrl) ? s.registrationUrl! : isAblerProductUrl(c.registrationUrl) ? c.registrationUrl! : null }))
      .filter((x) => x.url && (!x.s.availabilityCheckedAt || x.s.availabilityCheckedAt < new Date(now.getTime() - 3 * 3600_000)));
    if (!targets.length) {
      return {
        status: demoted.length ? "success" : "skipped",
        message: `No upcoming-season session has a publicly checkable availability page yet – availability not checked (it stays "unknown"). Staleness audit: ${demoted.length} demoted.`,
        stats: { checked: 0, demoted: demoted.length },
      };
    }
    let checked = 0, changed = 0, failed = 0, notifications = 0;
    for (const t of targets.slice(0, 60)) {
      try {
        const r = await checkAblerProduct(t.url!, { sourceId: t.c.sourceId, jobRunId });
        const upd = await applySessionUpdate(
          t.s.id,
          { availability: r.availability, ...(r.capacity != null ? { capacityRemaining: r.capacity } : {}) },
          "availability check (Abler product page)",
          jobRunId,
          r.quote ? { field: "availability", snippet: r.quote, sourceUrl: t.url! } : undefined,
        );
        checked++;
        if (upd.changed) changed++;
        notifications += upd.notificationsSent;
      } catch (e) {
        failed++;
        log(`availability check failed for ${t.url}: ${(e as Error).message}`);
      }
    }
    await closeBrowser();
    return {
      status: failed && !checked ? "failed" : failed ? "partial" : "success",
      message: `Checked availability for ${checked} session(s); ${changed} changed; ${failed} failed.`,
      stats: { checked, changed, failed, notifications, demoted: demoted.length },
    };
  },

  async registration_window({ log }) {
    const db = await getDb();
    const now = new Date();
    const in24h = new Date(now.getTime() + 24 * 3600_000);
    const in48h = new Date(now.getTime() + 48 * 3600_000);
    const fmtWhen = (d: Date) =>
      d.toLocaleString("en-GB", { timeZone: "Atlantic/Reykjavik", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

    // Who follows a session: children who planned / are interested in it, and households that saved its course.
    type Follower = { householdId: number; childId: number | null };
    const followersOf = async (sessionIds: number[]) => {
      const out = new Map<number, Follower[]>();
      if (!sessionIds.length) return out;
      const kids = await db
        .select({ sessionId: schema.childSessions.sessionId, childId: schema.childSessions.childId, householdId: schema.children.householdId })
        .from(schema.childSessions)
        .innerJoin(schema.children, eq(schema.children.id, schema.childSessions.childId))
        .where(and(inArray(schema.childSessions.sessionId, sessionIds), inArray(schema.childSessions.status, ["interested", "planned"])));
      const saved = await db
        .select({ sessionId: schema.sessions.id, householdId: schema.savedCourses.householdId })
        .from(schema.savedCourses)
        .innerJoin(schema.sessions, eq(schema.sessions.courseId, schema.savedCourses.courseId))
        .where(inArray(schema.sessions.id, sessionIds));
      for (const k of kids) out.set(k.sessionId, [...(out.get(k.sessionId) ?? []), { householdId: k.householdId, childId: k.childId }]);
      for (const sv of saved) {
        const list = out.get(sv.sessionId) ?? [];
        // One reminder per household: skip a saved course when a child already follows the session.
        if (!list.some((f) => f.householdId === sv.householdId)) list.push({ householdId: sv.householdId, childId: null });
        out.set(sv.sessionId, list);
      }
      return out;
    };

    const opening = await db
      .select({ s: schema.sessions, c: schema.courses })
      .from(schema.sessions)
      .innerJoin(schema.courses, eq(schema.courses.id, schema.sessions.courseId))
      .where(and(gte(schema.sessions.registrationOpensAt, now), lte(schema.sessions.registrationOpensAt, in24h)));
    const closing = await db
      .select({ s: schema.sessions, c: schema.courses })
      .from(schema.sessions)
      .innerJoin(schema.courses, eq(schema.courses.id, schema.sessions.courseId))
      .where(and(gte(schema.sessions.registrationDeadline, now), lte(schema.sessions.registrationDeadline, in48h)));
    const followers = await followersOf([...opening, ...closing].map((r) => r.s.id));

    let sent = 0;
    let followed = 0;
    for (const { s, c } of opening) {
      const fs = followers.get(s.id) ?? [];
      if (fs.length) followed++;
      for (const f of fs) {
        if (
          await notify({
            householdId: f.householdId,
            childId: f.childId,
            kind: "registration_opening",
            title: `Registration opens soon: ${c.name}`,
            body: `Registration opens ${fmtWhen(s.registrationOpensAt!)} (Iceland time). Popular activities can fill quickly.`,
            link: `/courses/${c.id}`,
            dedupeKey: `regopen:${s.id}:${f.childId ?? `hh${f.householdId}`}`,
          })
        )
          sent++;
      }
    }
    for (const { s, c } of closing) {
      const fs = followers.get(s.id) ?? [];
      if (fs.length) followed++;
      for (const f of fs) {
        if (
          await notify({
            householdId: f.householdId,
            childId: f.childId,
            kind: "registration_deadline",
            title: `Registration closes soon: ${c.name}`,
            body: `The provider's registration deadline is ${fmtWhen(s.registrationDeadline!)} (Iceland time).`,
            link: `/courses/${c.id}`,
            dedupeKey: `regdeadline:${s.id}:${f.childId ?? `hh${f.householdId}`}`,
          })
        )
          sent++;
      }
    }
    // Intensive availability checks would run here for sources that support them.
    const intensive = (await activeSources()).filter((x) => x.supportsAvailability).length;
    log(`${opening.length} registration opening(s) in the next 24 h and ${closing.length} deadline(s) in the next 48 h; ${followed} followed by a family; ${sent} reminder(s) sent.`);
    if (!opening.length && !closing.length && !intensive) return { status: "skipped", message: "No registration openings or deadlines coming up.", stats: { reminders: 0 } };
    return { status: "success", message: `${sent} reminder(s) sent.`, stats: { reminders: sent, openings: opening.length, deadlines: closing.length } };
  },

  async discover_sources({ jobRunId, log }) {
    const db = await getDb();
    const sources = await activeSources();
    const all = await db.select().from(schema.sources);
    const candidates: { url: string; title: string; via: string }[] = [];
    const notes: string[] = [];
    for (const s of sources) {
      const adapter = getAdapter(s.adapter);
      if (!adapter?.discover) continue;
      try {
        const out = await adapter.discover({ source: s, jobRunId, planningSeason: config.planningSeason, force: true, aiBudget: { remaining: 0 }, log });
        candidates.push(...(out.discovered ?? []));
      } catch (e) {
        notes.push(`${s.name}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (aiAvailable()) {
      try {
        const known = [...new Set(all.map((s) => new URL(s.url).host.replace(/^www\./, "")))];
        candidates.push(...(await discoverWithWebSearch(config.planningSeason, known)));
      } catch (e) {
        notes.push(`AI web search: ${describeAiError(e)}`);
      }
    } else notes.push("AI web search discovery skipped (AI not configured).");
    const knownUrls = new Set(all.map((s) => s.url));
    let added = 0;
    for (const c of candidates) {
      if (knownUrls.has(c.url)) continue;
      const inserted = await db
        .insert(schema.reviewItems)
        .values({ kind: "discovered_source", title: c.title.slice(0, 200), details: { url: c.url, via: c.via }, dedupeKey: `discovered:${c.url}` })
        .onConflictDoNothing({ target: schema.reviewItems.dedupeKey })
        .returning({ id: schema.reviewItems.id });
      added += inserted.length;
    }
    notes.forEach((n) => log(n));
    const status = candidates.length || added ? (notes.length ? "partial" : "success") : notes.length ? "failed" : "skipped";
    return { status, message: `${added} new candidate source(s) queued for review.`, stats: { found: candidates.length, queued: added } };
  },

  async gap_reminders({ log }) {
    const db = await getDb();
    // Only real (upcoming-season) planners – never children in the historical demonstration.
    const kids = await db.select().from(schema.children).where(eq(schema.children.season, config.planningSeason));
    const today = new Date().toISOString().slice(0, 10);
    let sent = 0;
    for (const k of kids) {
      const input = await buildOptimizerInput(k.id, { keepPlanned: true, withCandidates: false });
      if (!input || input.preferences.summerEnd < today) continue;
      const plan = generatePlan(input, "balanced");
      const weeks = new Set(plan.gaps.flatMap((g) => [mondayOf(g.startDate), mondayOf(g.endDate)]));
      if (!weeks.size) continue;
      if (
        await notify({
          householdId: k.householdId,
          childId: k.id,
          kind: "uncovered_weeks",
          title: `${k.nickname}: ${weeks.size} summer week(s) not yet covered`,
          body: `The first open period starts ${plan.gaps[0].startDate}. Open your summer calendar to find activities – confirmed registrations stay as they are.`,
          link: `/summer?child=${k.id}`,
          dedupeKey: `gaps:${k.id}:${mondayOf(today)}`,
        })
      )
        sent++;
    }
    log(`${sent} uncovered-week reminder(s) sent.`);
    return { status: kids.length ? "success" : "skipped", message: `${sent} reminder(s) sent.`, stats: { children: kids.length, reminders: sent } };
  },

  /** On demand: re-verify one course before a parent registers. */
  async verify_course({ jobRunId, params, log }) {
    const db = await getDb();
    const courseId = Number(params.courseId);
    const [course] = await db.select().from(schema.courses).where(eq(schema.courses.id, courseId));
    if (!course) return { status: "failed", message: "Course not found.", stats: {} };
    if (course.dataStatus === "demo") return { status: "skipped", message: "Demo listing – there is no real source to verify against.", stats: {} };
    const [source] = course.sourceId ? await db.select().from(schema.sources).where(eq(schema.sources.id, course.sourceId)) : [];
    if (!source || !getAdapter(source.adapter) || INACTIVE_SOURCE_STATUSES.includes(source.status as never)) {
      return { status: "skipped", message: "This listing's source cannot be checked automatically. Please confirm on the provider's website.", stats: {} };
    }
    // Curated (manually extracted) listings: compare the recorded evidence with the live page.
    if (source.adapter === "curated" && course.sourceUrl) {
      try {
        const live = await liveText(course.sourceUrl, { sourceId: source.id, jobRunId, force: true });
        const ev = await db.select().from(schema.fieldEvidence).where(and(eq(schema.fieldEvidence.entity, "course"), eq(schema.fieldEvidence.entityId, courseId)));
        const hay = normaliseForMatch(live.text);
        const quotes = [...new Set(ev.map((e) => e.snippet).filter((x): x is string => !!x))];
        const present = quotes.filter((q) => hay.includes(normaliseForMatch(q))).length;
        const historical = course.dataStatus === "historical";
        return {
          status: present === quotes.length ? "success" : "partial",
          message:
            `${present} of ${quotes.length} recorded facts are still on the live page.` +
            (historical ? " This is a historical listing: it is not re-imported and is never bookable." : present < quotes.length ? " The page has changed – an administrator will review it." : ""),
          stats: { quotes: quotes.length, present },
        };
      } catch (e) {
        return { status: "failed", message: `Could not reach the source page: ${(e as Error).message}`, stats: {} };
      }
    }
    // Live availability on Abler product pages, where available.
    const sess = await db.select().from(schema.sessions).where(eq(schema.sessions.courseId, courseId));
    const ablerSessions = sess.filter((x) => isAblerProductUrl(x.registrationUrl ?? course.registrationUrl));
    let availabilityChecked = 0;
    for (const x of ablerSessions.slice(0, 10)) {
      const url = isAblerProductUrl(x.registrationUrl) ? x.registrationUrl! : course.registrationUrl!;
      try {
        const a = await checkAblerProduct(url, { sourceId: source.id, jobRunId });
        await applySessionUpdate(x.id, { availability: a.availability, ...(a.capacity != null ? { capacityRemaining: a.capacity } : {}) }, "on-demand availability check", jobRunId, a.quote ? { field: "availability", snippet: a.quote, sourceUrl: url } : undefined);
        availabilityChecked++;
      } catch (e) {
        log(`availability check failed: ${(e as Error).message}`);
      }
    }
    if (ablerSessions.length) await closeBrowser();
    const r = await refreshSource(source, jobRunId, true, log);
    if (!r.ok) return { status: "failed", message: `Could not reach the source: ${r.error}`, stats: { availabilityChecked } };
    const [after] = await db.select().from(schema.courses).where(eq(schema.courses.id, courseId));
    const verifiedNow = !!after?.lastVerifiedAt && after.lastVerifiedAt.getTime() > Date.now() - 5 * 60_000;
    return {
      status: verifiedNow ? "success" : "partial",
      message: (verifiedNow ? "Re-checked against the source just now." : "The source was refreshed, but this listing was not found on it any more.") + (availabilityChecked ? ` Live availability checked for ${availabilityChecked} session(s).` : " Availability is not published by this source."),
      stats: { created: r.stats.created, updated: r.stats.updated, availabilityChecked },
    };
  },
};

/**
 * Import a curated dataset from the archived snapshots only (no network) – used by the seed so the
 * historical demonstration works offline. Logged as a job run like any other import.
 */
export async function importCuratedOffline(dataset: string) {
  const db = await getDb();
  const [source] = await db.select().from(schema.sources).where(eq(schema.sources.key, "curated-2026"));
  if (!source) throw new Error("curated-2026 source missing – run seedSources first");
  const { DATASETS } = await import("@/lib/ingestion/adapters/curated");
  const { curatedToExtracted } = await import("@/lib/curated/types");
  const { readSnapshot } = await import("@/lib/ingestion/snapshots");
  const pages = DATASETS[dataset] ?? [];
  const [run] = await db.insert(schema.jobRuns).values({ jobKey: "refresh_known", trigger: "cli", status: "running", message: `Offline import of curated dataset ${dataset}` }).returning();
  const out: AdapterOutcome = { courses: [], unchangedUrls: [], warnings: [], sourceTexts: {} };
  for (const p of pages) {
    const snap = readSnapshot(p.url);
    if (!snap) {
      out.warnings.push(`No snapshot for ${p.url}`);
      continue;
    }
    out.sourceTexts![p.url] = snap.text;
    out.courses.push(...curatedToExtracted(p));
  }
  const stats = await persistCourses(out.courses, source, { jobRunId: run.id, sourceTexts: out.sourceTexts });
  await writeExtractionLogs(source, run.id, out, stats);
  const summary = { pages: pages.length, records: out.courses.length, created: stats.created, updated: stats.updated, rejected: stats.rejected, sessions: stats.sessionsUpserted };
  await db.update(schema.jobRuns).set({ status: out.warnings.length ? "partial" : "success", finishedAt: new Date(), stats: summary, message: [`Offline import of curated dataset ${dataset}`, ...out.warnings].join("\n") }).where(eq(schema.jobRuns.id, run.id));
  await db.update(schema.sources).set({ lastSuccessAt: new Date(), status: "active" }).where(eq(schema.sources.id, source.id));
  return summary;
}

/** Run a job with logging and an overlap guard. */
export async function runJob(
  key: JobKey,
  trigger: "schedule" | "manual" | "on_demand" | "cron_http" | "cli",
  params: Record<string, unknown> = {},
): Promise<JobResult & { runId: number }> {
  const db = await getDb();
  const handler = handlers[key];
  if (!handler) throw new Error(`Unknown job "${key}"`);

  if (key !== "verify_course") {
    const [running] = await db
      .select()
      .from(schema.jobRuns)
      .where(and(eq(schema.jobRuns.jobKey, key), eq(schema.jobRuns.status, "running"), gte(schema.jobRuns.startedAt, new Date(Date.now() - 2 * 3600_000))))
      .orderBy(desc(schema.jobRuns.startedAt))
      .limit(1);
    if (running) {
      const [row] = await db.insert(schema.jobRuns).values({ jobKey: key, trigger, status: "skipped", finishedAt: new Date(), message: `Previous run #${running.id} still in progress.` }).returning();
      return { runId: row.id, status: "skipped", message: row.message!, stats: {} };
    }
  }

  const [run] = await db.insert(schema.jobRuns).values({ jobKey: key, trigger, status: "running", stats: params as Record<string, string> }).returning();
  const lines: string[] = [];
  const log = (m: string) => {
    lines.push(m);
    if (process.env.NODE_ENV !== "test") console.log(`[job ${key}#${run.id}] ${m}`);
  };
  try {
    const result = await handler({ jobRunId: run.id, params, log });
    await db
      .update(schema.jobRuns)
      .set({ status: result.status, finishedAt: new Date(), stats: JSON.parse(JSON.stringify(result.stats)), message: [result.message, ...lines].join("\n").slice(0, 8000) })
      .where(eq(schema.jobRuns.id, run.id));
    return { runId: run.id, ...result };
  } catch (e) {
    const msg = e instanceof Error ? `${e.message}` : String(e);
    await db.update(schema.jobRuns).set({ status: "failed", finishedAt: new Date(), error: msg, message: lines.join("\n").slice(0, 8000) }).where(eq(schema.jobRuns.id, run.id));
    return { runId: run.id, status: "failed", message: msg, stats: {} };
  }
}

/** Mark runs left "running" by a crashed process as failed. */
export async function recoverInterruptedRuns() {
  const db = await getDb();
  await db
    .update(schema.jobRuns)
    .set({ status: "failed", finishedAt: new Date(), error: "Interrupted (process stopped while running)." })
    .where(and(eq(schema.jobRuns.status, "running"), lt(schema.jobRuns.startedAt, new Date(Date.now() - 2 * 3600_000))));
}

