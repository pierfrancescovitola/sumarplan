/**
 * Deterministic constraint-based schedule optimiser. Module 6. PLAN-4..PLAN-8
 *
 * No AI is involved here: the same input always yields the same plans.
 *
 * Model
 *  - Time is a set of weekdays in the child's summer window (public holidays excluded),
 *    each with a required childcare window [careStart, careEnd].
 *  - Every placed item occupies [start, end) on each of its meeting days.
 *
 * Hard constraints (never violated)
 *  1. Eligible for the child's age / birth year / grade (unknown eligibility ⇒ not placed).
 *  2. Not historical, not cancelled, availability not sold out / closed / cancelled / waitlist.
 *  3. Entirely inside the summer window, with published dates and daily times.
 *  4. No overlap with blocked periods (full-day or partial-day).
 *  5. No overlap with any other item, incl. a travel buffer between different venues.
 *  6. Locked (registered) items are always kept, unchanged.
 *  7. Total known cost ≤ budget (and sessions without a published price are skipped when a budget is set).
 *  8. One-way travel from home ≤ max travel time (when both locations are known).
 *  9. Category not on the parent's "avoid" list; ≤ maxWeeksSameCategory per category.
 *
 * Search: greedy construction with strategy-specific scoring, re-scored after each placement,
 * with deterministic tie-breaking by session id. Gaps are reported, never filled with invented
 * activities. PLAN-7
 */
import {
  addDays,
  eachDay,
  icelandicSummerHolidays,
  isoWeekday,
  mondayOf,
  toMinutes,
  type ISODate,
} from "@/lib/domain/dates";
import { checkEligibility } from "@/lib/domain/eligibility";
import { categoryGroup, categoryLabel } from "@/lib/domain/taxonomy";
import { EXCLUDED_FROM_NEW_PLANS, AVAILABILITY } from "@/lib/domain/status";
import { travelMinutes } from "@/lib/domain/areas";
import type {
  Block,
  Gap,
  Geo,
  OptimizerInput,
  PlanItem,
  PlanResult,
  SessionCandidate,
  StrategyKey,
} from "./types";

export const GAP_THRESHOLD_MINUTES = 60;

/**
 * The same course (several weeks of it) is placed at most this many times per plan, and each
 * repeat scores lower than something new – parents asked for variety, not the same camp all
 * summer. "Maximum coverage" may repeat once more, since covering the hours is its purpose.
 */
export const MAX_SAME_COURSE = 2;
const REPEAT_FACTOR = 0.45;

type Weights = {
  coverage: number;
  interest: number;
  variety: number;
  cost: number;
  travel: number;
  groupBoost: Partial<Record<string, number>>;
};

export const STRATEGIES: Record<StrategyKey, { title: string; description: string; weights: Weights }> = {
  balanced: {
    title: "Balanced",
    description: "A mix of the child's interests, good childcare coverage, reasonable cost and travel.",
    weights: { coverage: 1, interest: 1.4, variety: 0.8, cost: 0.35, travel: 0.35, groupBoost: {} },
  },
  budget: {
    title: "Budget-friendly",
    description: "Keeps the total cost as low as possible while still covering the summer.",
    weights: { coverage: 0.8, interest: 0.5, variety: 0.3, cost: 2.5, travel: 0.2, groupBoost: {} },
  },
  sports: {
    title: "Sports-focused",
    description: "Prioritises sports and active courses.",
    weights: { coverage: 0.8, interest: 0.6, variety: 0.2, cost: 0.3, travel: 0.3, groupBoost: { sports: 1.6, nature: 0.4 } },
  },
  creative: {
    title: "Creative",
    description: "Prioritises arts, music, theatre, crafts and making.",
    weights: { coverage: 0.8, interest: 0.6, variety: 0.2, cost: 0.3, travel: 0.3, groupBoost: { creative: 1.6, stem: 0.5 } },
  },
  max_coverage: {
    title: "Maximum childcare coverage",
    description: "Covers as many of the required childcare hours as possible.",
    weights: { coverage: 2.6, interest: 0.4, variety: 0.2, cost: 0.15, travel: 0.15, groupBoost: {} },
  },
  min_travel: {
    title: "Minimum travel",
    description: "Prefers courses close to home and avoids crossing town between activities.",
    weights: { coverage: 0.8, interest: 0.6, variety: 0.3, cost: 0.3, travel: 2.5, groupBoost: {} },
  },
};

export const STRATEGY_ORDER: StrategyKey[] = ["balanced", "budget", "sports", "creative", "max_coverage", "min_travel"];

// ------------------------------------------------------------------ interval helpers

type Interval = { start: number; end: number; loc: Geo | null; key: string };

function meetingDays(
  startDate: ISODate,
  endDate: ISODate,
  weekdays: number[] | null,
  holidays: Set<string>,
): ISODate[] {
  const wd = weekdays && weekdays.length ? weekdays : [1, 2, 3, 4, 5];
  return eachDay(startDate, endDate).filter((d) => wd.includes(isoWeekday(d)) && !holidays.has(d));
}

function overlaps(a: { start: number; end: number }, b: { start: number; end: number }): boolean {
  return a.start < b.end && b.start < a.end;
}

/** Sum of the union of intervals clipped to [lo, hi). */
function unionMinutes(intervals: { start: number; end: number }[], lo: number, hi: number): number {
  const clipped = intervals
    .map((i) => ({ start: Math.max(lo, i.start), end: Math.min(hi, i.end) }))
    .filter((i) => i.end > i.start)
    .sort((a, b) => a.start - b.start);
  let total = 0;
  let curS = -1;
  let curE = -1;
  for (const i of clipped) {
    if (i.start > curE) {
      if (curE > curS) total += curE - curS;
      curS = i.start;
      curE = i.end;
    } else curE = Math.max(curE, i.end);
  }
  if (curE > curS) total += curE - curS;
  return total;
}

// ------------------------------------------------------------------ state

class Calendar {
  byDay = new Map<ISODate, Interval[]>();
  constructor(
    private holidays: Set<string>,
    private blocks: Block[],
  ) {}

  blockConflict(days: ISODate[], start: number, end: number): Block | null {
    for (const b of this.blocks) {
      for (const d of days) {
        if (d < b.startDate || d > b.endDate) continue;
        if (b.allDay) return b;
        if (b.startTime && b.endTime && overlaps({ start, end }, { start: toMinutes(b.startTime), end: toMinutes(b.endTime) }))
          return b;
      }
    }
    return null;
  }

  /** Overlap (including travel buffer between different venues) with existing items. */
  itemConflict(days: ISODate[], start: number, end: number, loc: Geo | null): string | null {
    for (const d of days) {
      for (const i of this.byDay.get(d) ?? []) {
        let buffer = 0;
        if (loc && i.loc && (loc.lat !== i.loc.lat || loc.lng !== i.loc.lng)) buffer = travelMinutes(loc, i.loc);
        if (overlaps({ start: start - buffer, end: end + buffer }, i)) return i.key;
      }
    }
    return null;
  }

  add(days: ISODate[], start: number, end: number, loc: Geo | null, key: string) {
    for (const d of days) {
      const arr = this.byDay.get(d) ?? [];
      arr.push({ start, end, loc, key });
      this.byDay.set(d, arr);
    }
  }

  holiday(d: ISODate) {
    return this.holidays.has(d);
  }
}

type Prepared = {
  c: SessionCandidate;
  days: ISODate[];
  start: number;
  end: number;
  weeks: string[];
  travelFromHome: number | null;
  warnings: string[];
};

// ------------------------------------------------------------------ main

export function generatePlans(input: OptimizerInput, strategies: StrategyKey[] = STRATEGY_ORDER): PlanResult[] {
  return strategies.map((s) => generatePlan(input, s));
}

export function generatePlan(input: OptimizerInput, strategy: StrategyKey): PlanResult {
  const { preferences: p, season, child } = input;
  const def = STRATEGIES[strategy];
  const w = def.weights;
  const holidays = new Set(icelandicSummerHolidays(season));
  const careStart = toMinutes(p.careStart);
  const careEnd = toMinutes(p.careEnd);
  const careLen = Math.max(1, careEnd - careStart);

  // Required time per day (weekdays in window, minus holidays and blocks).
  const requiredByDay = new Map<ISODate, { start: number; end: number }[]>();
  const coveredByBlocks = new Map<ISODate, { start: number; end: number }[]>();
  for (const d of eachDay(p.summerStart, p.summerEnd)) {
    if (isoWeekday(d) > 5 || holidays.has(d)) continue;
    let windows = [{ start: careStart, end: careEnd }];
    for (const b of input.blocks) {
      if (d < b.startDate || d > b.endDate) continue;
      const bi = b.allDay || !b.startTime || !b.endTime ? { start: 0, end: 24 * 60 } : { start: toMinutes(b.startTime), end: toMinutes(b.endTime) };
      if (b.countsAsCovered) {
        const arr = coveredByBlocks.get(d) ?? [];
        arr.push(bi);
        coveredByBlocks.set(d, arr);
      } else {
        // The family has the child during this block – it is not required childcare time.
        windows = windows.flatMap((win) => {
          if (!overlaps(win, bi)) return [win];
          const parts = [];
          if (bi.start > win.start) parts.push({ start: win.start, end: bi.start });
          if (bi.end < win.end) parts.push({ start: bi.end, end: win.end });
          return parts;
        });
      }
    }
    if (windows.length) requiredByDay.set(d, windows);
  }

  const cal = new Calendar(holidays, input.blocks);
  const items: PlanItem[] = [];
  const warnings: string[] = [];
  const excluded: Record<string, number> = {};
  const exclude = (reason: string) => (excluded[reason] = (excluded[reason] ?? 0) + 1);
  const categoryWeeks = new Map<string, Set<string>>();
  let cost = 0;
  let costUnknown = 0;

  const noteCategoryWeeks = (cat: string | null, weeks: string[]) => {
    if (!cat) return;
    const set = categoryWeeks.get(cat) ?? new Set<string>();
    weeks.forEach((wk) => set.add(wk));
    categoryWeeks.set(cat, set);
  };

  // ---- 1. place fixed items (registered = locked; planned = kept when regenerating gaps)
  const fixedSorted = [...input.fixed].sort((a, b) => Number(b.locked) - Number(a.locked) || a.key.localeCompare(b.key));
  for (const f of fixedSorted) {
    const days = meetingDays(f.startDate, f.endDate, f.weekdays, holidays);
    const s = toMinutes(f.startTime);
    const e = toMinutes(f.endTime);
    const itemWarnings: string[] = [];
    if (!f.locked) {
      // A kept (planned, not registered) item must still satisfy hard constraints.
      const blk = cal.blockConflict(days, s, e);
      if (blk) {
        warnings.push(`"${f.title}" was dropped from this plan: it conflicts with "${blk.title}".`);
        continue;
      }
      if (cal.itemConflict(days, s, e, f.location)) {
        warnings.push(`"${f.title}" was dropped from this plan: it overlaps a registered activity.`);
        continue;
      }
    } else {
      const blk = cal.blockConflict(days, s, e);
      if (blk) itemWarnings.push(`Overlaps your blocked period "${blk.title}". Registered items are never moved automatically.`);
      const clash = cal.itemConflict(days, s, e, f.location);
      if (clash) itemWarnings.push("Overlaps another registered activity.");
    }
    cal.add(days, s, e, f.location, f.key);
    if (f.priceIsk != null) cost += f.priceIsk;
    noteCategoryWeeks(f.category, [...new Set(days.map(mondayOf))]);
    items.push({
      key: f.key,
      source: f.locked ? "fixed" : "kept",
      sessionId: f.sessionId ?? null,
      courseId: f.courseId ?? null,
      title: f.title,
      provider: null,
      category: f.category,
      startDate: f.startDate,
      endDate: f.endDate,
      startTime: f.startTime,
      endTime: f.endTime,
      priceIsk: f.priceIsk,
      travelMinutes: child.home && f.location ? travelMinutes(child.home, f.location) : null,
      locked: f.locked,
      warnings: itemWarnings,
      dataStatus: null,
      availability: null,
    });
  }

  // ---- 2. filter candidates by static hard constraints
  const placedSessionIds = new Set(input.fixed.map((f) => f.sessionId).filter(Boolean) as number[]);
  const notInterested = new Set(input.notInterested);
  const pool: Prepared[] = [];
  const alternativesPool: Prepared[] = [];
  for (const c of input.candidates) {
    if (placedSessionIds.has(c.sessionId)) continue;
    if (notInterested.has(c.sessionId)) { exclude("Marked not interested"); continue; }
    const r = screenCandidate(c, input, holidays);
    if ("excluded" in r) {
      exclude(r.excluded);
      if (r.alternative) alternativesPool.push(r.alternative);
      continue;
    }
    pool.push(r.prepared);
  }

  // ---- 3. greedy construction
  const targetWeeksFraction = p.intensity === "full" ? 1 : p.intensity === "some" ? 0.6 : 0.3;
  const allWeeks = new Set([...requiredByDay.keys()].map(mondayOf));
  const activeWeeks = () => {
    const s = new Set<string>();
    for (const [d, arr] of cal.byDay) if (arr.length && requiredByDay.has(d)) s.add(mondayOf(d));
    return s;
  };

  const coveredMinutesOnDay = (d: ISODate, extra?: { start: number; end: number }) => {
    const req = requiredByDay.get(d);
    if (!req) return 0;
    const occ = [...(cal.byDay.get(d) ?? []), ...(coveredByBlocks.get(d) ?? []), ...(extra ? [extra] : [])];
    return req.reduce((sum, win) => sum + unionMinutes(occ, win.start, win.end), 0);
  };

  const used = new Set<number>();
  const courseUses = new Map<number, number>();
  for (const f of input.fixed) if (f.courseId) courseUses.set(f.courseId, (courseUses.get(f.courseId) ?? 0) + 1);
  const maxSame = strategy === "max_coverage" ? MAX_SAME_COURSE + 1 : MAX_SAME_COURSE;
  // Safety bound; each iteration places one session.
  for (let iter = 0; iter < 200; iter++) {
    if (p.intensity !== "full" && allWeeks.size && activeWeeks().size >= Math.ceil(allWeeks.size * targetWeeksFraction)) break;

    let best: { prep: Prepared; score: number } | null = null;
    for (const prep of pool) {
      const { c } = prep;
      if (used.has(c.sessionId)) continue;
      if (p.budgetIsk != null && cost + (c.priceIsk ?? 0) > p.budgetIsk) continue;
      if (cal.blockConflict(prep.days, prep.start, prep.end)) continue;
      if (cal.itemConflict(prep.days, prep.start, prep.end, c.location)) continue;
      const uses = courseUses.get(c.courseId) ?? 0;
      if (uses >= maxSame) continue;
      const catWeeks = c.category ? categoryWeeks.get(c.category) : undefined;
      if (catWeeks && new Set([...catWeeks, ...prep.weeks]).size > p.maxWeeksSameCategory) continue;

      // marginal coverage (fraction of a care day, summed over days, normalised per week)
      let gain = 0;
      for (const d of prep.days) gain += coveredMinutesOnDay(d, prep) - coveredMinutesOnDay(d);
      const coverage = gain / (careLen * 5);
      if (coverage <= 0 && p.intensity === "full") continue; // adds nothing the family needs
      if (prep.days.every((d) => !requiredByDay.has(d))) continue; // entirely during blocked/non-required time

      const interest = c.category && p.interests.includes(c.category) ? 1 : p.interests.length ? 0 : 0.4;
      const variety = c.category && categoryWeeks.has(c.category) ? 0 : 0.5; // repeats are capped by maxWeeksSameCategory
      const weeksCount = Math.max(1, prep.weeks.length);
      const costPerWeek = (c.priceIsk ?? 0) / weeksCount;
      const costTerm = costPerWeek / 20000; // ~1.0 for a typical 20,000 ISK week
      const travelTerm = prep.travelFromHome != null ? prep.travelFromHome / 30 : 0.5;
      const boost = w.groupBoost[categoryGroup(c.category)] ?? 0;
      const certainty = (c.availability === "unknown" ? 0.6 : 1) * (c.dataStatus === "unverified" ? 0.85 : 1) * (c.stale ? 0.8 : 1);

      // Benefit is what the family gains; cost and travel only rank options, they never
      // turn a needed placement into "nothing" (benefit / (1 + penalty) stays > 0).
      const benefit = (w.coverage * coverage + w.interest * interest + w.variety * variety + boost) * certainty;
      const score = (benefit / (1 + w.cost * costTerm + w.travel * travelTerm)) * REPEAT_FACTOR ** uses;

      if (
        !best ||
        score > best.score + 1e-9 ||
        (Math.abs(score - best.score) <= 1e-9 && c.sessionId < best.prep.c.sessionId)
      ) {
        best = { prep, score };
      }
    }
    if (!best || best.score <= 0) break;

    const { c } = best.prep;
    used.add(c.sessionId);
    courseUses.set(c.courseId, (courseUses.get(c.courseId) ?? 0) + 1);
    cal.add(best.prep.days, best.prep.start, best.prep.end, c.location, `session:${c.sessionId}`);
    cost += c.priceIsk ?? 0;
    if (c.priceIsk == null) costUnknown++;
    noteCategoryWeeks(c.category, best.prep.weeks);
    items.push(toItem(best.prep, "chosen"));
  }

  // ---- 4. coverage & gaps
  let required = 0;
  let covered = 0;
  const dayUncovered = new Map<ISODate, number>();
  for (const [d, wins] of requiredByDay) {
    const req = wins.reduce((s, x) => s + (x.end - x.start), 0);
    const cov = coveredMinutesOnDay(d);
    required += req;
    covered += cov;
    if (req - cov >= GAP_THRESHOLD_MINUTES) dayUncovered.set(d, req - cov);
  }
  const gaps = buildGaps(dayUncovered, careLen, holidays, (start, end) => gapReason(start, end, input, pool, alternativesPool, used, cost, p.budgetIsk));

  // ---- 5. alternatives: unknown/waitlist sessions that would fall in gap periods
  const inGap = (prep: Prepared) => gaps.some((g) => prep.c.startDate! <= g.endDate && prep.c.endDate! >= g.startDate);
  const alternatives = alternativesPool
    .filter(inGap)
    .filter((prep) => !cal.blockConflict(prep.days, prep.start, prep.end))
    .sort((a, b) => Number(!(a.c.category && p.interests.includes(a.c.category))) - Number(!(b.c.category && p.interests.includes(b.c.category))) || a.c.sessionId - b.c.sessionId)
    .slice(0, 6)
    .map((prep) => toItem(prep, "chosen"));

  items.sort((a, b) => a.startDate.localeCompare(b.startDate) || a.startTime.localeCompare(b.startTime));
  const cats: Record<string, number> = {};
  for (const it of items) if (it.category) cats[it.category] = (cats[it.category] ?? 0) + 1;
  const travels = items.map((i) => i.travelMinutes).filter((x): x is number => x != null);

  if (items.some((i) => i.warnings.some((x) => x.startsWith("Availability unknown"))))
    warnings.push("Some courses have unknown availability. Confirm with the provider before relying on them.");
  const usesDemo = items.some((i) => i.dataStatus === "demo");
  if (usesDemo) warnings.push("This plan uses demonstration data, not real course offerings.");
  if (input.historicalDemo) warnings.push(`Historical demonstration: these are real courses from summer ${season}. They can no longer be booked.`);
  const chosenItems = items.filter((i) => i.source === "chosen");
  const interestMatchPct = p.interests.length && chosenItems.length
    ? Math.round((chosenItems.filter((i) => i.category && p.interests.includes(i.category)).length / chosenItems.length) * 100)
    : null;

  return {
    strategy,
    title: def.title,
    description: def.description,
    items,
    gaps,
    alternatives,
    totals: {
      costIsk: cost,
      costUnknownCount: costUnknown,
      requiredMinutes: required,
      coveredMinutes: covered,
      coveragePct: required ? Math.round((covered / required) * 1000) / 10 : 100,
      avgTravelMinutes: travels.length ? Math.round(travels.reduce((a, b) => a + b, 0) / travels.length) : null,
      interestMatchPct,
      categories: cats,
      usesDemoData: usesDemo,
    },
    excluded,
    warnings,
  };
}

/**
 * Why a candidate can't be planned for this child at all (same rules as plan generation), or null
 * when it passes the static checks. Calendar clashes are not checked here. Used by the assistant
 * to explain a rejected change.
 */
export function exclusionReason(c: SessionCandidate, input: OptimizerInput): string | null {
  const r = screenCandidate(c, input, new Set(icelandicSummerHolidays(input.season)));
  return "excluded" in r ? r.excluded : null;
}

/**
 * Static hard constraints for one candidate (eligibility, season, window, avoid-list, travel,
 * budget-needs-price, availability). Shared by plan generation and the per-week alternatives
 * finder so both apply exactly the same rules.
 */
function screenCandidate(
  c: SessionCandidate,
  input: OptimizerInput,
  holidays: Set<string>,
): { prepared: Prepared } | { excluded: string; alternative?: Prepared } {
  const { preferences: p, season, child } = input;
  if (c.dataStatus === "historical" && !input.historicalDemo) return { excluded: "Historical (previous season)" };
  if (c.cancelled || c.availability === "cancelled") return { excluded: "Cancelled" };
  if (!c.startDate || !c.endDate || !c.startTime || !c.endTime) return { excluded: "Dates or times not published" };
  if (c.startDate < p.summerStart || c.endDate > p.summerEnd) return { excluded: "Outside the summer holiday" };
  const elig = checkEligibility(c.eligibility, child, season);
  if (elig.status === "ineligible") return { excluded: "Not eligible for the child's age" };
  if (elig.status === "unknown") return { excluded: "Age requirement not published" };
  if (c.category && p.avoid.includes(c.category)) return { excluded: "Category the parent wants to avoid" };
  const days = meetingDays(c.startDate, c.endDate, c.weekdays, holidays);
  if (!days.length) return { excluded: "No meeting days" };
  const start = toMinutes(c.startTime);
  const end = toMinutes(c.endTime);
  const travelFromHome = child.home && c.location ? travelMinutes(child.home, c.location) : null;
  if (travelFromHome != null && p.maxTravelMinutes != null && travelFromHome > p.maxTravelMinutes) return { excluded: "Too far from home" };
  if (p.budgetIsk != null && c.priceIsk == null) return { excluded: "Price not published (budget set)" };

  const itemWarnings: string[] = [];
  if (c.availability === "unknown" && !input.historicalDemo) itemWarnings.push("Availability unknown – check with the provider before relying on this.");
  if (c.dataStatus === "unverified") itemWarnings.push("Unverified listing – details may change.");
  if (c.dataStatus === "demo") itemWarnings.push("Demo data – not a real course.");
  if (c.stale) itemWarnings.push("Information may be out of date (source not reachable recently).");
  if (!c.location) itemWarnings.push("Location not published – travel time not checked.");
  if (c.priceIsk == null) itemWarnings.push("Price not published.");
  const prepared: Prepared = { c, days, start, end, weeks: [...new Set(days.map(mondayOf))], travelFromHome, warnings: itemWarnings };
  if (EXCLUDED_FROM_NEW_PLANS.includes(c.availability))
    return { excluded: AVAILABILITY[c.availability].label, alternative: c.availability === "waitlist" ? prepared : undefined };
  if (c.availability === "unknown" && !p.includeUnknownAvailability && !input.historicalDemo)
    return { excluded: "Availability unknown (excluded by preference)", alternative: prepared };
  return { prepared };
}

export type WeekAlternative = {
  item: PlanItem;
  /** Matches one of the child's interests. */
  interestMatch: boolean;
  /** Share (0–100) of the week's required childcare time this session would cover. */
  coversPct: number;
};

/**
 * Alternatives for one week (Mon–Fri starting `weekStart`): sessions the child could do that week
 * without breaking any hard constraint, given everything already in the calendar except the item
 * being replaced. Used for "Find activities for this week" and "Replace". Deterministic.
 */
export function findWeekAlternatives(
  input: OptimizerInput,
  weekStart: ISODate,
  opts: { replaceKey?: string | null; limit?: number } = {},
): WeekAlternative[] {
  const p = input.preferences;
  const holidays = new Set(icelandicSummerHolidays(input.season));
  const mon = mondayOf(weekStart);
  const fri = addDays(mon, 4);
  const cal = new Calendar(holidays, input.blocks);
  const fixed = input.fixed.filter((f) => f.key !== opts.replaceKey);
  for (const f of fixed) cal.add(meetingDays(f.startDate, f.endDate, f.weekdays, holidays), toMinutes(f.startTime), toMinutes(f.endTime), f.location, f.key);
  const taken = new Set(input.fixed.map((f) => f.sessionId).filter(Boolean) as number[]);
  const notInterested = new Set(input.notInterested);
  const careStart = toMinutes(p.careStart);
  const careEnd = toMinutes(p.careEnd);
  const weekDays = eachDay(mon, fri).filter((d) => !holidays.has(d) && d >= p.summerStart && d <= p.summerEnd);
  const weekRequired = Math.max(1, weekDays.length * (careEnd - careStart));

  const out: (WeekAlternative & { sort: number[] })[] = [];
  for (const c of input.candidates) {
    if (taken.has(c.sessionId) || notInterested.has(c.sessionId)) continue;
    if (!c.startDate || !c.endDate || c.startDate > fri || c.endDate < mon) continue;
    const r = screenCandidate(c, input, holidays);
    if (!("prepared" in r)) continue;
    const prep = r.prepared;
    if (cal.blockConflict(prep.days, prep.start, prep.end)) continue;
    if (cal.itemConflict(prep.days, prep.start, prep.end, c.location)) continue;
    const inWeek = prep.days.filter((d) => d >= mon && d <= fri);
    const covered = inWeek.length * Math.max(0, Math.min(prep.end, careEnd) - Math.max(prep.start, careStart));
    const interestMatch = !!(c.category && p.interests.includes(c.category));
    const coversPct = Math.min(100, Math.round((covered / weekRequired) * 100));
    out.push({
      item: toItem(prep, "chosen"),
      interestMatch,
      coversPct,
      sort: [interestMatch ? 0 : 1, -coversPct, prep.travelFromHome ?? 999, c.priceIsk ?? 1e9, c.sessionId],
    });
  }
  out.sort((x, y) => {
    for (let i = 0; i < x.sort.length; i++) if (x.sort[i] !== y.sort[i]) return x.sort[i] - y.sort[i];
    return 0;
  });
  return out.slice(0, opts.limit ?? 8).map(({ item, interestMatch, coversPct }) => ({ item, interestMatch, coversPct }));
}

function toItem(prep: Prepared, source: PlanItem["source"]): PlanItem {
  const { c } = prep;
  return {
    key: `session:${c.sessionId}`,
    source,
    sessionId: c.sessionId,
    courseId: c.courseId,
    title: c.courseName,
    provider: c.providerName,
    category: c.category,
    startDate: c.startDate!,
    endDate: c.endDate!,
    startTime: c.startTime!,
    endTime: c.endTime!,
    priceIsk: c.priceIsk,
    travelMinutes: prep.travelFromHome,
    locked: false,
    warnings: prep.warnings,
    dataStatus: c.dataStatus,
    availability: c.availability,
  };
}

/** Merge consecutive uncovered weekdays (weekends/holidays don't break a run) into gap ranges. */
function buildGaps(
  dayUncovered: Map<ISODate, number>,
  careLen: number,
  holidays: Set<string>,
  reasonFor: (start: ISODate, end: ISODate) => string,
): Gap[] {
  const days = [...dayUncovered.keys()].sort();
  const gaps: Gap[] = [];
  let run: ISODate[] = [];
  const flush = () => {
    if (!run.length) return;
    const minutes = run.reduce((s, d) => s + dayUncovered.get(d)!, 0);
    gaps.push({
      startDate: run[0],
      endDate: run[run.length - 1],
      days: run.length,
      uncoveredMinutes: minutes,
      partial: run.some((d) => dayUncovered.get(d)! < careLen),
      reason: reasonFor(run[0], run[run.length - 1]),
    });
    run = [];
  };
  for (const d of days) {
    const prev = run[run.length - 1];
    if (prev) {
      // Same gap only if every day in between is a weekend or public holiday.
      let contiguous = true;
      for (let x = addDays(prev, 1); x < d; x = addDays(x, 1)) {
        if (isoWeekday(x) <= 5 && !holidays.has(x)) { contiguous = false; break; }
      }
      if (!contiguous) flush();
    }
    run.push(d);
  }
  flush();
  return gaps;
}

function gapReason(
  start: ISODate,
  end: ISODate,
  input: OptimizerInput,
  pool: Prepared[],
  alternatives: Prepared[],
  used: Set<number>,
  cost: number,
  budget: number | null,
): string {
  const touches = (prep: Prepared) => prep.c.startDate! <= end && prep.c.endDate! >= start;
  const unused = pool.filter((x) => touches(x) && !used.has(x.c.sessionId));
  if (unused.some((x) => budget != null && cost + (x.c.priceIsk ?? 0) > budget)) return "Budget limit reached – eligible courses exist for these dates.";
  if (unused.length) return "Remaining eligible courses clash with existing commitments, travel time or variety limits.";
  if (alternatives.some(touches)) return "Only waitlisted or unknown-availability options found for these dates.";
  const anyListing = input.candidates.some((c) => c.startDate && c.endDate && c.startDate <= end && c.endDate >= start);
  if (anyListing) return "No eligible course in the database fits these dates for this child.";
  return "No courses for these dates in the database yet.";
}

export function describeCategoryCounts(cats: Record<string, number>): string {
  return Object.entries(cats)
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${categoryLabel(k)} ×${n}`)
    .join(", ");
}
