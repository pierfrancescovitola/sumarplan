/** Everything the family calendar needs for one household and season, as plain serialisable data. */
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { buildOptimizerInput, loadPreferences } from "./load";
import { generatePlan } from "@/lib/optimizer/solver";
import { addDays, eachDay, icelandicSummerHolidays, isoWeekday, mondayOf, toMinutes, type ISODate } from "@/lib/domain/dates";
import { schoolMilestones } from "@/lib/domain/schoolCalendars";
import { groupOf, type GroupKey } from "@/lib/domain/groups";
import { englishName } from "@/i18n/sourceText";

export type CalItem = {
  key: string;
  kind: "session" | "manual";
  sessionId: number | null;
  manualId: number | null;
  courseId: number | null;
  title: string;
  subtitle: string | null;
  provider: string | null;
  group: GroupKey;
  status: "registered" | "planned" | "waitlisted";
  startDate: ISODate;
  endDate: ISODate;
  weekdays: number[] | null;
  startTime: string;
  endTime: string;
  priceIsk: number | null;
  venue: string | null;
  registrationUrl: string | null;
  /** The provider changed dates, times or price (or cancelled) since the parent added it. */
  changed: boolean;
  /** Overlaps another confirmed activity or a period of time away – shown, never auto-removed. */
  conflict: string | null;
};

export type CalBlock = { id: number; title: string; kind: string; startDate: ISODate; endDate: ISODate; allDay: boolean; startTime: string | null; endTime: string | null };
export type CalGap = { startDate: ISODate; endDate: ISODate; days: number; partial: boolean };

export type Costs = {
  /** Registered activities */
  confirmedIsk: number;
  confirmedUnknown: number;
  /** Registered + suggested (the current plan) */
  estimatedIsk: number;
  estimatedUnknown: number;
};

export type ChildCalendar = {
  id: number;
  nickname: string;
  birthYear: number;
  age: number;
  summerStart: ISODate;
  summerEnd: ISODate;
  careStart: string;
  careEnd: string;
  items: CalItem[];
  blocks: CalBlock[];
  gaps: CalGap[];
  /** Weekdays that still need activities for part of the day (something is planned, but hours remain) */
  partialDays: ISODate[];
  /** Weekdays with nothing planned and no time away – what "still open" counts */
  openDays: ISODate[];
  coveragePct: number;
  costs: Costs;
  lastSchoolDay: ISODate;
  firstSchoolDay: ISODate;
  /** Editable profile (child panel) */
  profile: { interests: string[]; homeArea: string | null; maxTravelMinutes: number | null; budgetIsk: number | null };
};

export type FamilyCalendar = { season: number; children: ChildCalendar[]; weeks: ISODate[]; holidays: ISODate[] };

export async function loadFamilyCalendar(householdId: number, season: number): Promise<FamilyCalendar> {
  const db = await getDb();
  const kids = await db
    .select()
    .from(schema.children)
    .where(and(eq(schema.children.householdId, householdId), eq(schema.children.season, season)))
    .orderBy(schema.children.id);
  const children: ChildCalendar[] = [];
  for (const k of kids) {
    const prefs = await loadPreferences(db, k.id, season);
    const rows = await db
      .select({ cs: schema.childSessions, s: schema.sessions, c: schema.courses, p: schema.providers })
      .from(schema.childSessions)
      .innerJoin(schema.sessions, eq(schema.sessions.id, schema.childSessions.sessionId))
      .innerJoin(schema.courses, eq(schema.courses.id, schema.sessions.courseId))
      .innerJoin(schema.providers, eq(schema.providers.id, schema.courses.providerId))
      .where(and(eq(schema.childSessions.childId, k.id), inArray(schema.childSessions.status, ["registered", "planned", "waitlisted"])));
    const items: CalItem[] = rows
      .filter(({ s }) => s.startDate && s.endDate && s.startTime && s.endTime)
      .map(({ cs, s, c, p }) => {
        const snap = cs.snapshot as Record<string, unknown> | null;
        const changed = !!snap && (["startDate", "endDate", "startTime", "endTime", "priceIsk"].some((f) => snap[f] !== (s as Record<string, unknown>)[f]) || s.availability === "cancelled");
        return {
          key: `s${s.id}`,
          kind: "session",
          sessionId: s.id,
          manualId: null,
          courseId: c.id,
          title: c.name,
          subtitle: englishName(c),
          provider: p.name,
          group: groupOf(c.category),
          status: cs.status as CalItem["status"],
          startDate: s.startDate!,
          endDate: s.endDate!,
          weekdays: s.weekdays,
          startTime: s.startTime!,
          endTime: s.endTime!,
          priceIsk: s.priceIsk,
          venue: [c.venue, c.municipality].filter(Boolean).join(", ") || null,
          registrationUrl: s.registrationUrl ?? c.registrationUrl,
          changed,
          conflict: null,
        };
      });
    const manual = await db.select().from(schema.manualActivities).where(eq(schema.manualActivities.childId, k.id));
    for (const m of manual) {
      if (m.status !== "registered" && m.status !== "planned") continue;
      items.push({
        key: `m${m.id}`,
        kind: "manual",
        sessionId: null,
        manualId: m.id,
        courseId: null,
        title: m.title,
        subtitle: m.provider,
        provider: m.provider,
        group: "camps",
        status: m.status,
        startDate: m.startDate,
        endDate: m.endDate,
        weekdays: m.weekdays,
        startTime: m.startTime,
        endTime: m.endTime,
        priceIsk: m.priceIsk,
        venue: m.location,
        registrationUrl: null,
        changed: false,
        conflict: null,
      });
    }
    const blocks = (await db.select().from(schema.calendarBlocks).where(eq(schema.calendarBlocks.childId, k.id))).map((b) => ({
      id: b.id,
      title: b.title,
      kind: b.kind,
      startDate: b.startDate,
      endDate: b.endDate,
      allDay: b.allDay,
      startTime: b.startTime,
      endTime: b.endTime,
    }));
    // Coverage and open periods from what's already in the calendar (no new suggestions).
    const input = await buildOptimizerInput(k.id, { keepPlanned: true, withCandidates: false });
    const current = input ? generatePlan(input, "balanced") : null;
    const holidays = new Set(icelandicSummerHolidays(season));
    markConflicts(items, blocks, holidays);
    const gaps = (current?.gaps ?? []).map((g) => ({ startDate: g.startDate, endDate: g.endDate, days: g.days, partial: g.partial }));
    // Per weekday: fully open (nothing planned, not away) vs. partly open (≥ 2 h of the parent's
    // hours still uncovered). Small edges – a camp ending at 15:15 when care ends at 16:00 – are
    // not shown as needing activities.
    const care = [toMinutes(prefs.careStart), toMinutes(prefs.careEnd)] as const;
    const dayItems = (d: ISODate) => items.filter((i) => i.status !== "waitlisted" && d >= i.startDate && d <= i.endDate && (i.weekdays?.length ? i.weekdays : [1, 2, 3, 4, 5]).includes(isoWeekday(d)));
    const uncovered = (d: ISODate) => {
      const iv = dayItems(d).map((i) => [Math.max(care[0], toMinutes(i.startTime)), Math.min(care[1], toMinutes(i.endTime))]).filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
      let covered = 0, cur = care[0];
      for (const [a, b] of iv) { if (b > cur) { covered += b - Math.max(a, cur); cur = b; } }
      return care[1] - care[0] - covered;
    };
    const gapDaysAll = gaps.flatMap((g) => eachDay(g.startDate, g.endDate)).filter((d) => isoWeekday(d) <= 5 && !holidays.has(d));
    const openDays = gapDaysAll.filter((d) => !dayItems(d).length);
    const partialDays = gapDaysAll.filter((d) => dayItems(d).length && uncovered(d) >= 120);
    const sum = (xs: CalItem[]) => ({ isk: xs.reduce((s, i) => s + (i.priceIsk ?? 0), 0), unknown: xs.filter((i) => i.priceIsk == null).length });
    const conf = sum(items.filter((i) => i.status === "registered"));
    const est = sum(items.filter((i) => i.status === "registered" || i.status === "planned"));
    children.push({
      id: k.id,
      nickname: k.nickname,
      birthYear: k.birthYear,
      age: season - k.birthYear,
      summerStart: prefs.summerStart,
      summerEnd: prefs.summerEnd,
      careStart: prefs.careStart,
      careEnd: prefs.careEnd,
      items: items.sort((a, b) => a.startDate.localeCompare(b.startDate) || a.startTime.localeCompare(b.startTime)),
      blocks,
      gaps,
      partialDays,
      openDays,
      coveragePct: current?.totals.coveragePct ?? 0,
      costs: { confirmedIsk: conf.isk, confirmedUnknown: conf.unknown, estimatedIsk: est.isk, estimatedUnknown: est.unknown },
      ...schoolMilestones(prefs.summerStart, prefs.summerEnd),
      profile: { interests: prefs.interests, homeArea: prefs.homeArea ?? k.area, maxTravelMinutes: prefs.maxTravelMinutes, budgetIsk: prefs.budgetIsk },
    });
  }
  // From the week of the last school day to the week school starts again (milestones are visible).
  const start = children.length ? children.map((c) => c.lastSchoolDay).sort()[0] : `${season}-06-08`;
  const end = children.length ? children.map((c) => c.firstSchoolDay).sort().at(-1)! : `${season}-08-21`;
  const weeks: ISODate[] = [];
  for (let m = mondayOf(start); m <= end; m = addDays(m, 7)) weeks.push(m);
  return { season, children, weeks, holidays: icelandicSummerHolidays(season) };
}

/** Flag confirmed activities that overlap each other or a whole-day period away. Nothing is removed. */
export function markConflicts(items: CalItem[], blocks: CalBlock[], holidays: Set<string>) {
  const days = (i: CalItem) => eachDay(i.startDate, i.endDate).filter((d) => (i.weekdays?.length ? i.weekdays : [1, 2, 3, 4, 5]).includes(isoWeekday(d)) && !holidays.has(d));
  const confirmed = items.filter((i) => i.status === "registered");
  for (const a of confirmed) {
    const ad = new Set(days(a));
    for (const b of confirmed) {
      if (a === b) continue;
      const sameDay = days(b).some((d) => ad.has(d));
      if (sameDay && toMinutes(a.startTime) < toMinutes(b.endTime) && toMinutes(b.startTime) < toMinutes(a.endTime)) {
        a.conflict = `Overlaps ${b.title}`;
        break;
      }
    }
    if (a.conflict) continue;
    const away = blocks.find((bl) => bl.allDay && bl.kind !== "childcare_arranged" && [...ad].some((d) => d >= bl.startDate && d <= bl.endDate));
    if (away) a.conflict = `During ${away.title}`;
  }
}
