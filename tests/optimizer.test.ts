import { describe, it, expect } from "vitest";
import { findWeekAlternatives, generatePlan, generatePlans } from "@/lib/optimizer/solver";
import { candidate, input, prefs, fixed, block, assertNoOverlaps } from "./helpers";

describe("optimizer – scheduling conflicts (PLAN-6)", () => {
  it("never places two overlapping sessions", () => {
    const a = candidate({ sessionId: 1, startTime: "09:00", endTime: "12:00" });
    const b = candidate({ sessionId: 2, startTime: "11:00", endTime: "15:00", category: "arts" });
    const c = candidate({ sessionId: 3, startTime: "13:00", endTime: "16:00", category: "music" });
    for (const plan of generatePlans(input({ candidates: [a, b, c] }))) {
      assertNoOverlaps(plan.items);
    }
  });

  it("allows morning + afternoon courses when there is time to travel between venues", () => {
    const morning = candidate({ sessionId: 1, startTime: "09:00", endTime: "12:00", location: { lat: 64.1466, lng: -21.9426, label: "A" } });
    const afternoonFar = candidate({ sessionId: 2, startTime: "12:05", endTime: "16:00", category: "arts", location: { lat: 64.0671, lng: -21.9377, label: "Hafnarfjörður" } });
    const afternoonNear = candidate({ sessionId: 3, startTime: "13:00", endTime: "16:00", category: "music", location: { lat: 64.1466, lng: -21.9426, label: "A" } });
    const plan = generatePlan(input({ candidates: [morning, afternoonFar, afternoonNear] }), "balanced");
    const ids = plan.items.map((i) => i.sessionId);
    expect(ids).toContain(1);
    expect(ids).not.toContain(2); // 5 minutes is not enough to cross to Hafnarfjörður
    expect(ids).toContain(3);
  });

  it("is deterministic", () => {
    const cands = [1, 2, 3, 4, 5].map((i) => candidate({ sessionId: i, startDate: i % 2 ? "2027-06-14" : "2027-06-21", endDate: i % 2 ? "2027-06-18" : "2027-06-25", category: ["football", "arts", "music", "sailing", "swimming"][i - 1] }));
    const a = generatePlans(input({ candidates: cands }));
    const b = generatePlans(input({ candidates: [...cands].reverse() }));
    expect(a.map((p) => p.items.map((i) => i.key))).toEqual(b.map((p) => p.items.map((i) => i.key)));
  });

  it("produces six distinct strategies", () => {
    const plans = generatePlans(input({ candidates: [candidate()] }));
    expect(plans.map((p) => p.strategy)).toEqual(["balanced", "budget", "sports", "creative", "max_coverage", "min_travel"]);
  });

  it("budget strategy prefers the cheaper of two equivalent courses", () => {
    const cheap = candidate({ sessionId: 1, priceIsk: 9000, category: "arts" });
    const pricey = candidate({ sessionId: 2, priceIsk: 45000, category: "arts" });
    const plan = generatePlan(input({ candidates: [pricey, cheap] }), "budget");
    expect(plan.items.map((i) => i.sessionId)).toEqual([1]);
  });

  it("sports strategy prefers sports over creative courses", () => {
    const sport = candidate({ sessionId: 1, category: "football" });
    const art = candidate({ sessionId: 2, category: "arts" });
    expect(generatePlan(input({ candidates: [art, sport] }), "sports").items[0].sessionId).toBe(1);
    expect(generatePlan(input({ candidates: [art, sport] }), "creative").items[0].sessionId).toBe(2);
  });
});

describe("optimizer – age eligibility", () => {
  it("excludes sessions the child is too young or too old for", () => {
    const tooOld = candidate({ sessionId: 1, eligibility: { ageMin: 13, ageMax: 16, birthYearMin: null, birthYearMax: null, gradeMin: null, gradeMax: null } });
    const ok = candidate({ sessionId: 2, startDate: "2027-06-21", endDate: "2027-06-25" });
    const plan = generatePlan(input({ candidates: [tooOld, ok] }), "balanced");
    expect(plan.items.map((i) => i.sessionId)).toEqual([2]);
    expect(plan.excluded["Not eligible for the child's age"]).toBe(1);
  });

  it("respects birth-year rules", () => {
    const born2016to2017 = candidate({ sessionId: 1, eligibility: { ageMin: null, ageMax: null, birthYearMin: 2016, birthYearMax: 2017, gradeMin: null, gradeMax: null } });
    expect(generatePlan(input({ candidates: [born2016to2017] }), "balanced").items).toHaveLength(0); // child born 2018
    const child2017 = input({ candidates: [born2016to2017], child: { birthYear: 2017, grade: null, home: null } });
    expect(generatePlan(child2017, "balanced").items).toHaveLength(1);
  });

  it("does not place sessions whose age requirement is not published", () => {
    const unknown = candidate({ eligibility: { ageMin: null, ageMax: null, birthYearMin: null, birthYearMax: null, gradeMin: null, gradeMax: null } });
    const plan = generatePlan(input({ candidates: [unknown] }), "balanced");
    expect(plan.items).toHaveLength(0);
    expect(plan.excluded["Age requirement not published"]).toBe(1);
  });
});

describe("optimizer – availability (AV-3)", () => {
  it("never places sold-out, closed, cancelled or waitlist sessions", () => {
    const cands = (["sold_out", "closed", "cancelled", "waitlist"] as const).map((a, i) => candidate({ sessionId: i + 1, availability: a }));
    for (const plan of generatePlans(input({ candidates: cands }))) expect(plan.items).toHaveLength(0);
  });

  it("offers waitlisted sessions only as alternatives in gaps", () => {
    const plan = generatePlan(input({ candidates: [candidate({ sessionId: 7, availability: "waitlist" })] }), "balanced");
    expect(plan.items).toHaveLength(0);
    expect(plan.alternatives.map((a) => a.sessionId)).toEqual([7]);
  });

  it("places unknown-availability sessions only with a warning, and not at all when excluded", () => {
    const unk = candidate({ sessionId: 9, availability: "unknown" });
    const plan = generatePlan(input({ candidates: [unk] }), "balanced");
    expect(plan.items[0].warnings.join(" ")).toMatch(/Availability unknown/);
    expect(plan.warnings.join(" ")).toMatch(/unknown availability/);
    const strict = generatePlan(input({ candidates: [unk], preferences: prefs({ includeUnknownAvailability: false }) }), "balanced");
    expect(strict.items).toHaveLength(0);
    expect(strict.alternatives).toHaveLength(1);
  });

  it("never schedules historical courses", () => {
    const plan = generatePlan(input({ candidates: [candidate({ dataStatus: "historical" })] }), "balanced");
    expect(plan.items).toHaveLength(0);
  });
});

describe("optimizer – missing information (ACC-2)", () => {
  it("skips sessions without dates or times instead of guessing", () => {
    const noTimes = candidate({ sessionId: 1, startTime: null, endTime: null });
    const noDates = candidate({ sessionId: 2, startDate: null, endDate: null });
    const plan = generatePlan(input({ candidates: [noTimes, noDates] }), "max_coverage");
    expect(plan.items).toHaveLength(0);
    expect(plan.excluded["Dates or times not published"]).toBe(2);
  });

  it("skips sessions without a price when a budget is set", () => {
    const plan = generatePlan(input({ candidates: [candidate({ priceIsk: null })], preferences: prefs({ budgetIsk: 50000 }) }), "balanced");
    expect(plan.items).toHaveLength(0);
  });

  it("never exceeds the budget", () => {
    const cands = [1, 2].map((i) => candidate({ sessionId: i, priceIsk: 30000, startDate: i === 1 ? "2027-06-14" : "2027-06-21", endDate: i === 1 ? "2027-06-18" : "2027-06-25" }));
    for (const plan of generatePlans(input({ candidates: cands, preferences: prefs({ budgetIsk: 40000 }) }))) {
      expect(plan.totals.costIsk).toBeLessThanOrEqual(40000);
      expect(plan.items).toHaveLength(1);
      expect(plan.gaps[0].reason).toMatch(/Budget/);
    }
  });
});

describe("optimizer – registered courses (REG-6)", () => {
  it("always keeps locked registered items and schedules around them", () => {
    const reg = fixed({ startTime: "09:00", endTime: "12:00" });
    const clash = candidate({ sessionId: 2, startTime: "10:00", endTime: "16:00" });
    const afternoon = candidate({ sessionId: 3, startTime: "13:00", endTime: "16:00", category: "arts" });
    for (const plan of generatePlans(input({ candidates: [clash, afternoon], fixed: [reg] }))) {
      expect(plan.items.find((i) => i.key === "session:1")?.locked).toBe(true);
      expect(plan.items.map((i) => i.sessionId)).not.toContain(2);
      assertNoOverlaps(plan.items);
    }
  });

  it("keeps a registered item even if it conflicts with a later block, and warns", () => {
    const reg = fixed({ startDate: "2027-06-21", endDate: "2027-06-25" });
    const plan = generatePlan(input({ fixed: [reg], blocks: [block()] }), "balanced");
    const item = plan.items.find((i) => i.key === "session:1")!;
    expect(item).toBeTruthy();
    expect(item.warnings.join(" ")).toMatch(/blocked period/);
  });

  it("regenerating gaps preserves kept planned items and only fills uncovered time (PLAN-8)", () => {
    const kept = fixed({ key: "session:5", sessionId: 5, locked: false, personalStatus: "planned", startTime: "09:00", endTime: "16:00" });
    const sameWeek = candidate({ sessionId: 6, startTime: "09:00", endTime: "16:00" });
    const nextWeek = candidate({ sessionId: 7, startDate: "2027-06-21", endDate: "2027-06-25" });
    const plan = generatePlan(input({ candidates: [sameWeek, nextWeek], fixed: [kept] }), "balanced");
    expect(plan.items.map((i) => i.sessionId).sort()).toEqual([5, 7]);
  });
});

describe("optimizer – manually blocked dates (CAL-4)", () => {
  it("never places sessions during a full-day block, and blocked days are not gaps", () => {
    const during = candidate({ sessionId: 1, startDate: "2027-06-21", endDate: "2027-06-25" });
    const plan = generatePlan(input({ candidates: [during], blocks: [block()] }), "max_coverage");
    expect(plan.items).toHaveLength(0);
    expect(plan.gaps.every((g) => g.endDate < "2027-06-21")).toBe(true);
  });

  it("respects partial-day blocks", () => {
    const partial = block({ startDate: "2027-06-14", endDate: "2027-06-18", allDay: false, startTime: "13:00", endTime: "16:00", title: "Swim practice at home" });
    const fullDay = candidate({ sessionId: 1, startTime: "09:00", endTime: "16:00" });
    const morning = candidate({ sessionId: 2, startTime: "09:00", endTime: "12:30", category: "arts" });
    const plan = generatePlan(input({ candidates: [fullDay, morning], blocks: [partial] }), "balanced");
    expect(plan.items.map((i) => i.sessionId)).toEqual([2]);
  });

  it("reports gaps instead of inventing activities (PLAN-7)", () => {
    const plan = generatePlan(input({ candidates: [] }), "balanced");
    expect(plan.items).toHaveLength(0);
    expect(plan.gaps).toHaveLength(1);
    expect(plan.gaps[0]).toMatchObject({ startDate: "2027-06-14", endDate: "2027-06-25", days: 9 });
    expect(plan.gaps[0].reason).toMatch(/No courses/);
  });

  it("treats 17 June as a public holiday (no childcare required)", () => {
    const plan = generatePlan(input({ preferences: prefs({ summerStart: "2027-06-14", summerEnd: "2027-06-18" }) }), "balanced");
    expect(plan.gaps[0].days).toBe(4);
  });
});

describe("alternatives for one week (calendar: find / replace)", () => {
  const week = "2027-06-14";
  it("only offers eligible sessions in that week that fit around registered items and blocks", () => {
    const reg = fixed({ key: "session:1", sessionId: 1, startTime: "09:00", endTime: "12:00" });
    const clash = candidate({ sessionId: 10, startTime: "10:00", endTime: "13:00" });
    const afternoon = candidate({ sessionId: 11, startTime: "13:00", endTime: "16:00", location: { lat: 64.1466, lng: -21.9426, label: "Pool" } });
    const otherWeek = candidate({ sessionId: 12, startDate: "2027-06-21", endDate: "2027-06-25" });
    const tooOld = candidate({ sessionId: 13, startTime: "13:00", endTime: "16:00", eligibility: { ageMin: 12, ageMax: 14, birthYearMin: null, birthYearMax: null, gradeMin: null, gradeMax: null } });
    const soldOut = candidate({ sessionId: 14, startTime: "13:00", endTime: "16:00", availability: "sold_out" });
    const alts = findWeekAlternatives(input({ fixed: [reg], candidates: [clash, afternoon, otherWeek, tooOld, soldOut] }), week);
    expect(alts.map((a) => a.item.sessionId)).toEqual([11]);
  });

  it("frees the replaced item's time and ranks interest matches first", () => {
    const planned = fixed({ key: "session:1", sessionId: 1, startTime: "09:00", endTime: "16:00", locked: false, personalStatus: "planned" });
    const art = candidate({ sessionId: 20, category: "arts" });
    const football = candidate({ sessionId: 21, category: "football" });
    const inp = input({ fixed: [planned], candidates: [football, art], preferences: prefs({ interests: ["arts"] }) });
    expect(findWeekAlternatives(inp, week)).toHaveLength(0); // the week is full
    const alts = findWeekAlternatives(inp, week, { replaceKey: "session:1" });
    expect(alts.map((a) => a.item.sessionId)).toEqual([20, 21]);
    expect(alts[0]).toMatchObject({ interestMatch: true, coversPct: 100 });
  });

  it("never offers anything inside a blocked period", () => {
    const alts = findWeekAlternatives(input({ blocks: [block({ startDate: "2027-06-14", endDate: "2027-06-18" })], candidates: [candidate({ sessionId: 30 })] }), week);
    expect(alts).toHaveLength(0);
  });
});

describe("variety: the same course is not repeated all summer", () => {
  it("places at most two weeks of one course (three in the maximum-coverage plan)", () => {
    const weeks = ["2027-06-14", "2027-06-21", "2027-06-28", "2027-07-05"];
    const camp = weeks.map((w, i) => candidate({ sessionId: 500 + i, courseId: 77, category: "day_camp", startDate: w, endDate: `2027-${w.slice(5, 7)}-${String(Number(w.slice(8)) + 4).padStart(2, "0")}` }));
    const inp = input({ candidates: camp, preferences: prefs({ summerStart: "2027-06-14", summerEnd: "2027-07-09", maxWeeksSameCategory: 12 }) });
    for (const p of generatePlans(inp)) {
      const n = p.items.filter((i) => i.courseId === 77).length;
      expect(n).toBeLessThanOrEqual(p.strategy === "max_coverage" ? 3 : 2);
      if (n < 4) expect(p.gaps.length).toBeGreaterThan(0); // the rest stays open rather than inventing anything
    }
  });
});
