import { describe, it, expect } from "vitest";
import { groupActivities, variantLabels, type GroupableRow } from "@/lib/domain/activityGroups";
import { CURATED_2026 } from "../data/curated/summer-2026";
import { COURSE_DESCRIPTIONS_2026 } from "../data/curated/descriptions-2026";

const course = (id: number, o: Partial<GroupableRow["course"]> = {}): GroupableRow["course"] => ({
  id, name: `Course ${id}`, nameEn: null, groupKey: null, groupName: null, groupNameEn: null,
  ageMin: null, ageMax: null, birthYearMin: null, birthYearMax: null, gradeMin: null, gradeMax: null, ...o,
});
const row = (c: GroupableRow["course"], o: Partial<GroupableRow> = {}): GroupableRow => ({
  course: c, status: { state: "unknown", label: "Availability unknown" }, firstDate: null, lastDate: null,
  minPrice: null, maxPrice: null, times: [], sessionCount: 0, ...o,
});

describe("groupActivities", () => {
  const g = { groupKey: "p#art", groupName: "Art workshops", groupNameEn: "Art" };
  const young = row(course(1, { ...g, name: "Art (6–9)", ageMin: 6, ageMax: 9 }), { firstDate: "2026-06-15", lastDate: "2026-06-19", minPrice: 15000, maxPrice: 18700, times: ["09:00–12:00"], sessionCount: 3, status: { state: "sold_out", label: "Sold out" } });
  const solo = row(course(2), { firstDate: "2026-06-10" });
  const old = row(course(3, { ...g, name: "Art (10–12)", ageMin: 10, ageMax: 12 }), { firstDate: "2026-06-22", lastDate: "2026-08-14", minPrice: 14000, maxPrice: 18700, times: ["13:00–16:00"], sessionCount: 3, status: { state: "open", label: "Registration open" } });

  it("merges variants into one row at the first variant's position; others stay as they are", () => {
    const out = groupActivities([young, solo, old]);
    expect(out.map((r) => r.course.id)).toEqual([1, 2]);
    expect(out[1]).toEqual({ ...solo, variants: [solo] });
    expect(out[0].variants.map((v) => v.course.id)).toEqual([1, 3]);
  });

  it("shows the group name, the widest ages, overall dates, lowest price, all hours and the best status", () => {
    const [a] = groupActivities([young, old]);
    expect(a.course).toMatchObject({ id: 1, name: "Art workshops", nameEn: "Art", ageMin: 6, ageMax: 12 });
    expect(a).toMatchObject({ firstDate: "2026-06-15", lastDate: "2026-08-14", minPrice: 14000, maxPrice: 18700, times: ["09:00–12:00", "13:00–16:00"], sessionCount: 6 });
    expect(a.status.state).toBe("open");
  });

  it("drops an age bound that any variant leaves open", () => {
    const open = row(course(4, { ...g, ageMin: null, ageMax: 8 }));
    const [a] = groupActivities([young, open]);
    expect(a.course.ageMin).toBeNull();
    expect(a.course.ageMax).toBe(9);
  });

  it("keeps the group name when the filters leave only one variant", () => {
    const [a] = groupActivities([old]);
    expect(a.course.name).toBe("Art workshops");
    expect(a.course.ageMin).toBe(10);
  });
});

describe("variantLabels", () => {
  it("names only what differs between variants", () => {
    expect(variantLabels([{ course: course(1, { ageMin: 6, ageMax: 9 }), times: ["09:00–12:00"] }, { course: course(2, { ageMin: 10, ageMax: 12 }), times: ["13:00–16:00"] }])).toEqual(["Ages 6–9 · 09:00–12:00", "Ages 10–12 · 13:00–16:00"]);
    expect(variantLabels([{ course: course(1, { ageMin: 5, ageMax: 13 }), times: ["09:00–12:00"] }, { course: course(2, { ageMin: 5, ageMax: 13 }), times: ["09:00–16:00"] }])).toEqual(["09:00–12:00", "09:00–16:00"]);
    expect(variantLabels([{ course: course(1, { ageMin: 5, ageMax: 8 }), times: [] }, { course: course(2, { ageMin: 8, ageMax: 11 }), times: [] }])).toEqual(["Ages 5–8", "Ages 8–11"]);
  });
});

describe("curated activity groups (summer 2026)", () => {
  const members = new Map<string, { page: string; key: string; category: string; provider: string; group: { name: string } }[]>();
  for (const p of CURATED_2026)
    for (const c of p.courses)
      if (c.group) {
        const k = `${p.url}#${c.group.key}`;
        members.set(k, [...(members.get(k) ?? []), { page: p.url, key: c.key, category: c.category, provider: c.provider ?? p.provider, group: c.group }]);
      }

  it("each group has at least two variants of the same provider, category, name and card summary", () => {
    expect(members.size).toBeGreaterThan(0);
    for (const [k, ms] of members) {
      expect(ms.length, k).toBeGreaterThanOrEqual(2);
      expect(new Set(ms.map((m) => m.provider)).size, k).toBe(1);
      expect(new Set(ms.map((m) => m.category)).size, k).toBe(1);
      expect(new Set(ms.map((m) => m.group.name)).size, k).toBe(1);
      const summaries = ms.map((m) => COURSE_DESCRIPTIONS_2026.find((d) => d.page === m.page && d.key === m.key)?.summary);
      expect(new Set(summaries).size, `${k} – variants of one activity share the card text`).toBe(1);
    }
  });
});
