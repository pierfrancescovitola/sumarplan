/** Read-side queries shared by pages. */
import { and, asc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { DataStatus } from "@/lib/domain/status";
import { GROUPS, type GroupKey } from "@/lib/domain/groups";
import { courseStatus } from "@/lib/domain/registration";
import { addDays } from "@/lib/domain/dates";
import { groupActivities, type Grouped } from "@/lib/domain/activityGroups";

export type CourseFilters = {
  q?: string;
  category?: string;
  group?: GroupKey;
  /** Monday of a week: only courses with a session that week */
  week?: string;
  municipality?: string;
  age?: number;
  statuses: DataStatus[];
  season: number;
  /** Historical demo: only listings explicitly from that season. Upcoming: that season or no stated season. */
  historicalMode: boolean;
};

export async function listCourses(f: CourseFilters) {
  const db = await getDb();
  const where: SQL[] = [isNull(schema.courses.duplicateOf), inArray(schema.courses.dataStatus, f.statuses)];
  where.push(f.historicalMode ? eq(schema.courses.season, f.season) : or(eq(schema.courses.season, f.season), isNull(schema.courses.season), sql`${schema.courses.dataStatus} = 'historical'`)!);
  if (f.q) where.push(or(ilike(schema.courses.name, `%${f.q}%`), ilike(schema.providers.name, `%${f.q}%`), ilike(schema.courses.nameEn, `%${f.q}%`))!);
  if (f.category) where.push(eq(schema.courses.category, f.category));
  if (f.group) where.push(inArray(schema.courses.category, [...GROUPS[f.group].categories]));
  if (f.municipality) where.push(eq(schema.courses.municipality, f.municipality));
  if (f.age != null) {
    where.push(sql`(${schema.courses.ageMin} is null or ${schema.courses.ageMin} <= ${f.age})`);
    where.push(sql`(${schema.courses.ageMax} is null or ${schema.courses.ageMax} >= ${f.age})`);
    const by = f.season - f.age;
    where.push(sql`(${schema.courses.birthYearMin} is null or ${schema.courses.birthYearMin} <= ${by})`);
    where.push(sql`(${schema.courses.birthYearMax} is null or ${schema.courses.birthYearMax} >= ${by})`);
  }
  const rows = await db
    .select({ c: schema.courses, p: schema.providers })
    .from(schema.courses)
    .innerJoin(schema.providers, eq(schema.providers.id, schema.courses.providerId))
    .where(and(...where))
    .orderBy(
      sql`case ${schema.courses.dataStatus} when 'verified' then 0 when 'unverified' then 1 when 'demo' then 2 else 3 end`,
      asc(schema.courses.name),
    )
    .limit(300);
  const ids = rows.map((r) => r.c.id);
  const sessions = ids.length ? await db.select().from(schema.sessions).where(inArray(schema.sessions.courseId, ids)) : [];
  const weekEnd = f.week ? addDays(f.week, 4) : null;
  const out = rows.map(({ c, p }) => {
    const ss = sessions.filter((s) => s.courseId === c.id).sort((a, b) => (a.startDate ?? "").localeCompare(b.startDate ?? ""));
    const prices = ss.map((s) => s.priceIsk).filter((x): x is number => x != null);
    return {
      inWeek: !f.week || ss.some((s) => s.startDate && s.endDate && s.startDate <= weekEnd! && s.endDate >= f.week!),
      status: courseStatus(ss, { archivedSeason: c.dataStatus === "historical" ? c.season : null, cancelled: c.cancelled }),
      course: c,
      provider: p,
      sessionCount: ss.length,
      firstDate: ss.find((s) => s.startDate)?.startDate ?? null,
      lastDate: [...ss].reverse().find((s) => s.endDate)?.endDate ?? null,
      minPrice: prices.length ? Math.min(...prices) : null,
      maxPrice: prices.length ? Math.max(...prices) : null,
      times: [...new Set(ss.filter((s) => s.startTime && s.endTime).map((s) => `${s.startTime}–${s.endTime}`))],
      availability: [...new Set(ss.map((s) => s.availability))],
    };
  });
  // Courses with published dates first (soonest first), then the rest alphabetically.
  return out
    .filter((r) => r.inWeek)
    .sort((a, b) => (a.firstDate ? 0 : 1) - (b.firstDate ? 0 : 1) || (a.firstDate ?? "").localeCompare(b.firstDate ?? "") || a.course.name.localeCompare(b.course.name, "is"));
}

export type CourseRow = Awaited<ReturnType<typeof listCourses>>[number];
export type ActivityRow = Grouped<CourseRow>;

/**
 * Like listCourses, but variants of one activity (same group) become one row – for the lists
 * parents browse. Filters apply per variant first, so a card shows only the variants that match.
 */
export async function listActivities(f: CourseFilters): Promise<ActivityRow[]> {
  return groupActivities(await listCourses(f));
}

/** All variants of an activity group, with the hours and prices that tell them apart. */
export async function listGroupVariants(groupKey: string) {
  const db = await getDb();
  const cs = await db
    .select()
    .from(schema.courses)
    .where(and(eq(schema.courses.groupKey, groupKey), isNull(schema.courses.duplicateOf)))
    .orderBy(asc(schema.courses.id));
  const sessions = cs.length ? await db.select().from(schema.sessions).where(inArray(schema.sessions.courseId, cs.map((c) => c.id))) : [];
  return cs.map((c) => {
    const ss = sessions.filter((s) => s.courseId === c.id);
    const prices = ss.map((s) => s.priceIsk).filter((x): x is number => x != null);
    return {
      course: c,
      times: [...new Set(ss.filter((s) => s.startTime && s.endTime).map((s) => `${s.startTime}–${s.endTime}`))],
      minPrice: prices.length ? Math.min(...prices) : null,
    };
  });
}

/** Activity counts per interest group for the active season (homepage tiles). */
export async function countByGroup(f: Pick<CourseFilters, "statuses" | "season" | "historicalMode">): Promise<Record<GroupKey, number>> {
  const rows = await listActivities(f);
  const counts = Object.fromEntries(Object.keys(GROUPS).map((g) => [g, 0])) as Record<GroupKey, number>;
  for (const r of rows) for (const g of Object.keys(GROUPS) as GroupKey[]) if ((GROUPS[g].categories as readonly string[]).includes(r.course.category ?? "")) counts[g]++;
  return counts;
}

export async function getCourse(id: number) {
  const db = await getDb();
  const [row] = await db
    .select({ c: schema.courses, p: schema.providers, src: schema.sources })
    .from(schema.courses)
    .innerJoin(schema.providers, eq(schema.providers.id, schema.courses.providerId))
    .leftJoin(schema.sources, eq(schema.sources.id, schema.courses.sourceId))
    .where(eq(schema.courses.id, id));
  if (!row) return null;
  const sessions = await db.select().from(schema.sessions).where(eq(schema.sessions.courseId, id)).orderBy(asc(schema.sessions.startDate), asc(schema.sessions.id));
  const sessionIds = sessions.map((s) => s.id);
  const evidence = await db
    .select()
    .from(schema.fieldEvidence)
    .where(
      or(
        and(eq(schema.fieldEvidence.entity, "course"), eq(schema.fieldEvidence.entityId, id)),
        sessionIds.length ? and(eq(schema.fieldEvidence.entity, "session"), inArray(schema.fieldEvidence.entityId, sessionIds)) : sql`false`,
      ),
    );
  const versions = await db
    .select()
    .from(schema.recordVersions)
    .where(
      or(
        and(eq(schema.recordVersions.entity, "course"), eq(schema.recordVersions.entityId, id)),
        sessionIds.length ? and(eq(schema.recordVersions.entity, "session"), inArray(schema.recordVersions.entityId, sessionIds)) : sql`false`,
      ),
    )
    .orderBy(sql`${schema.recordVersions.changedAt} desc`)
    .limit(30);
  return { course: row.c, provider: row.p, source: row.src, sessions, evidence, versions };
}

export async function listMunicipalities(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.selectDistinct({ m: schema.courses.municipality }).from(schema.courses);
  return rows.map((r) => r.m).filter((m): m is string => !!m).sort((a, b) => a.localeCompare(b, "is"));
}
