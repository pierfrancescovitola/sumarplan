/**
 * Activity groups: variants of the same experience (different age groups, hours or weeks) are
 * separate courses in the database, each with its own eligibility and sessions – the planner and
 * the filters work on them unchanged. Lists merge the variants that survive the filters into one
 * row, so Explore shows one card per activity; the activity page lets parents pick the variant.
 */
import { describeEligibility, type EligibilityRule } from "./eligibility";
import { bestStatus, type RegistrationStatus } from "./registration";

type GroupableCourse = EligibilityRule & {
  id: number;
  name: string;
  nameEn: string | null;
  groupKey: string | null;
  groupName: string | null;
  groupNameEn: string | null;
};

export type GroupableRow = {
  course: GroupableCourse;
  status: RegistrationStatus;
  firstDate: string | null;
  lastDate: string | null;
  minPrice: number | null;
  maxPrice: number | null;
  times: string[];
  sessionCount: number;
};

export type Grouped<T extends GroupableRow> = T & { variants: T[] };

const min = (xs: (number | null)[]) => (xs.every((x) => x != null) ? Math.min(...(xs as number[])) : null);
const max = (xs: (number | null)[]) => (xs.every((x) => x != null) ? Math.max(...(xs as number[])) : null);
const minStr = (xs: (string | null)[]) => xs.filter((x): x is string => !!x).sort()[0] ?? null;
const maxStr = (xs: (string | null)[]) => xs.filter((x): x is string => !!x).sort().at(-1) ?? null;
const priceMin = (xs: (number | null)[]) => { const p = xs.filter((x): x is number => x != null); return p.length ? Math.min(...p) : null; };
const priceMax = (xs: (number | null)[]) => { const p = xs.filter((x): x is number => x != null); return p.length ? Math.max(...p) : null; };

/**
 * One row per activity, in the order of each activity's first variant. The first variant is the
 * representative (its id is the card's link); the merged row carries the group's name, the widest
 * eligibility (a bound is dropped if any variant leaves it open), the overall dates, the lowest and
 * highest price, all hours and the best registration status.
 */
export function groupActivities<T extends GroupableRow>(rows: T[]): Grouped<T>[] {
  const groups = new Map<string, T[]>();
  for (const r of rows) {
    const k = r.course.groupKey ?? `course:${r.course.id}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  return [...groups.values()].map((variants) => {
    const [rep] = variants;
    if (variants.length === 1 && !rep.course.groupName) return { ...rep, variants };
    const cs = variants.map((v) => v.course);
    return {
      ...rep,
      variants,
      course: {
        ...rep.course,
        name: rep.course.groupName ?? rep.course.name,
        nameEn: rep.course.groupName ? rep.course.groupNameEn : rep.course.nameEn,
        ageMin: min(cs.map((c) => c.ageMin)),
        ageMax: max(cs.map((c) => c.ageMax)),
        birthYearMin: min(cs.map((c) => c.birthYearMin)),
        birthYearMax: max(cs.map((c) => c.birthYearMax)),
        gradeMin: min(cs.map((c) => c.gradeMin)),
        gradeMax: max(cs.map((c) => c.gradeMax)),
      },
      status: bestStatus(variants.map((v) => v.status)),
      firstDate: minStr(variants.map((v) => v.firstDate)),
      lastDate: maxStr(variants.map((v) => v.lastDate)),
      minPrice: priceMin(variants.map((v) => v.minPrice)),
      maxPrice: priceMax(variants.map((v) => v.maxPrice)),
      times: [...new Set(variants.flatMap((v) => v.times))],
      sessionCount: variants.reduce((n, v) => n + v.sessionCount, 0),
    };
  });
}

/**
 * Short labels that tell a group's variants apart: the eligibility and/or hours, whichever differ
 * between them (e.g. "Ages 6–9 · 09:00–12:00"); the variant's own name if neither does.
 */
export function variantLabels(variants: { course: GroupableCourse; times: string[] }[]): string[] {
  const elig = variants.map((v) => describeEligibility(v.course) ?? "");
  const hours = variants.map((v) => v.times.join(", "));
  const differs = (xs: string[]) => new Set(xs).size > 1;
  return variants.map((v, i) => {
    const parts = [differs(elig) ? elig[i] : "", differs(hours) ? hours[i] || "Hours not published" : ""].filter(Boolean);
    return parts.length ? parts.join(" · ") : v.course.nameEn ?? v.course.name;
  });
}
