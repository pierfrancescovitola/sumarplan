/** Load everything the optimiser needs for one child from the database. */
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { getDb, schema, type DB } from "@/db";
import { config } from "@/lib/config";
import { AREAS, isArea } from "@/lib/domain/areas";
import { PreferencesSchema, defaultPreferences, type Preferences } from "@/lib/domain/preferences";
import type { Block, FixedItem, OptimizerInput, SessionCandidate } from "@/lib/optimizer/types";

export async function loadPreferences(db: DB, childId: number, season = config.planningSeason): Promise<Preferences> {
  const [row] = await db.select().from(schema.preferences).where(eq(schema.preferences.childId, childId));
  if (!row) return defaultPreferences(season);
  const parsed = PreferencesSchema.safeParse(row.data);
  return parsed.success ? parsed.data : defaultPreferences(season);
}

/**
 * Candidate sessions for a season. For the upcoming season, listings without a stated season are
 * included (they are unverified and usually have no dates). For a past season (historical demo)
 * only listings explicitly from that season are used.
 */
export async function loadCandidates(db: DB, season: number): Promise<SessionCandidate[]> {
  const seasonFilter = season < config.planningSeason ? eq(schema.courses.season, season) : or(eq(schema.courses.season, season), isNull(schema.courses.season));
  const rows = await db
    .select({ s: schema.sessions, c: schema.courses, p: schema.providers })
    .from(schema.sessions)
    .innerJoin(schema.courses, eq(schema.courses.id, schema.sessions.courseId))
    .innerJoin(schema.providers, eq(schema.providers.id, schema.courses.providerId))
    .where(and(seasonFilter, isNull(schema.courses.duplicateOf)));
  return rows.map(({ s, c, p }) => ({
    sessionId: s.id,
    courseId: c.id,
    courseName: c.name,
    providerName: p.name,
    category: c.category,
    dataStatus: c.dataStatus,
    stale: c.stale,
    cancelled: c.cancelled,
    availability: s.availability,
    startDate: s.startDate,
    endDate: s.endDate,
    weekdays: s.weekdays,
    startTime: s.startTime,
    endTime: s.endTime,
    priceIsk: s.priceIsk,
    location: c.lat != null && c.lng != null ? { lat: c.lat, lng: c.lng, label: c.venue } : null,
    eligibility: {
      ageMin: c.ageMin,
      ageMax: c.ageMax,
      birthYearMin: c.birthYearMin,
      birthYearMax: c.birthYearMax,
      gradeMin: c.gradeMin,
      gradeMax: c.gradeMax,
    },
    registrationOpensAt: s.registrationOpensAt?.toISOString() ?? null,
  }));
}

/**
 * Fixed items: registered sessions & manual activities (locked, REG-6/CAL-4) and – when
 * `keepPlanned` – planned/waitlisted sessions (preserved when regenerating gaps, PLAN-8).
 */
export async function loadFixed(db: DB, childId: number, keepPlanned: boolean): Promise<FixedItem[]> {
  const statuses = keepPlanned ? (["registered", "planned"] as const) : (["registered"] as const);
  const rows = await db
    .select({ cs: schema.childSessions, s: schema.sessions, c: schema.courses })
    .from(schema.childSessions)
    .innerJoin(schema.sessions, eq(schema.sessions.id, schema.childSessions.sessionId))
    .innerJoin(schema.courses, eq(schema.courses.id, schema.sessions.courseId))
    .where(and(eq(schema.childSessions.childId, childId), inArray(schema.childSessions.status, [...statuses])));
  const out: FixedItem[] = [];
  for (const { cs, s, c } of rows) {
    if (!s.startDate || !s.endDate || !s.startTime || !s.endTime) continue;
    out.push({
      key: `session:${s.id}`,
      kind: "session",
      sessionId: s.id,
      courseId: c.id,
      title: c.name,
      category: c.category,
      startDate: s.startDate,
      endDate: s.endDate,
      weekdays: s.weekdays,
      startTime: s.startTime,
      endTime: s.endTime,
      priceIsk: s.priceIsk,
      location: c.lat != null && c.lng != null ? { lat: c.lat, lng: c.lng, label: c.venue } : null,
      locked: cs.status === "registered",
      personalStatus: cs.status as FixedItem["personalStatus"],
    });
  }
  const manual = await db.select().from(schema.manualActivities).where(eq(schema.manualActivities.childId, childId));
  for (const m of manual) {
    if (m.status !== "registered" && !(keepPlanned && m.status === "planned")) continue;
    out.push({
      key: `manual:${m.id}`,
      kind: "manual",
      title: m.title,
      category: null,
      startDate: m.startDate,
      endDate: m.endDate,
      weekdays: m.weekdays,
      startTime: m.startTime,
      endTime: m.endTime,
      priceIsk: m.priceIsk,
      location: null,
      locked: m.status === "registered",
      personalStatus: m.status as FixedItem["personalStatus"],
    });
  }
  return out;
}

export async function loadBlocks(db: DB, childId: number): Promise<Block[]> {
  const rows = await db.select().from(schema.calendarBlocks).where(eq(schema.calendarBlocks.childId, childId));
  return rows.map((b) => ({
    id: b.id,
    title: b.title,
    kind: b.kind,
    startDate: b.startDate,
    endDate: b.endDate,
    allDay: b.allDay,
    startTime: b.startTime,
    endTime: b.endTime,
    countsAsCovered: b.countsAsCovered,
  }));
}

export async function buildOptimizerInput(
  childId: number,
  opts: { keepPlanned: boolean; withCandidates?: boolean; prefsOverride?: Preferences },
): Promise<OptimizerInput | null> {
  const db = await getDb();
  const [child] = await db.select().from(schema.children).where(eq(schema.children.id, childId));
  if (!child) return null;
  const season = child.season;
  const prefs = opts.prefsOverride ?? (await loadPreferences(db, childId, season));
  const areaKey = prefs.homeArea ?? child.area;
  const home = areaKey && isArea(areaKey) ? { lat: AREAS[areaKey].lat, lng: AREAS[areaKey].lng } : null;
  const notInterested = (
    await db
      .select({ id: schema.childSessions.sessionId })
      .from(schema.childSessions)
      .where(and(eq(schema.childSessions.childId, childId), eq(schema.childSessions.status, "not_interested")))
  ).map((r) => r.id);
  return {
    season,
    historicalDemo: season < config.planningSeason,
    child: { birthYear: child.birthYear, grade: child.grade, home },
    preferences: prefs,
    candidates: opts.withCandidates === false ? [] : await loadCandidates(db, season),
    fixed: await loadFixed(db, childId, opts.keepPlanned),
    blocks: await loadBlocks(db, childId),
    notInterested,
  };
}
