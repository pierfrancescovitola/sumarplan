/**
 * Parent-facing interest groups. Each group bundles taxonomy categories (lib/domain/taxonomy.ts)
 * and carries the visual identity used on cards, chips and the calendar.
 */
import { CATEGORIES, type Category, isCategory } from "./taxonomy";

export const GROUPS = {
  sports: {
    label: "Sports",
    categories: ["football", "handball", "basketball", "swimming", "gymnastics", "multisport", "golf", "tennis"],
    tint: "bg-sky-50 text-sky-800",
    solid: "bg-sky-600",
    ring: "ring-sky-200",
  },
  arts: {
    label: "Arts & crafts",
    categories: ["arts", "crafts", "reading_writing"],
    tint: "bg-rose-50 text-rose-800",
    solid: "bg-rose-500",
    ring: "ring-rose-200",
  },
  music: {
    label: "Music & drama",
    categories: ["music", "theatre"],
    tint: "bg-violet-50 text-violet-800",
    solid: "bg-violet-500",
    ring: "ring-violet-200",
  },
  nature: {
    label: "Nature & outdoors",
    categories: ["nature", "horse_riding", "sailing"],
    tint: "bg-emerald-50 text-emerald-800",
    solid: "bg-emerald-600",
    ring: "ring-emerald-200",
  },
  tech: {
    label: "Science & games",
    categories: ["science_tech", "chess"],
    tint: "bg-indigo-50 text-indigo-800",
    solid: "bg-indigo-500",
    ring: "ring-indigo-200",
  },
  camps: {
    label: "Day camps & adventure",
    categories: ["day_camp", "other"],
    tint: "bg-amber-50 text-amber-900",
    solid: "bg-amber-500",
    ring: "ring-amber-200",
  },
} as const satisfies Record<string, { label: string; categories: Category[]; tint: string; solid: string; ring: string }>;

export type GroupKey = keyof typeof GROUPS;
export const GROUP_KEYS = Object.keys(GROUPS) as GroupKey[];

export function isGroup(x: unknown): x is GroupKey {
  return typeof x === "string" && x in GROUPS;
}

export function groupOf(category: string | null | undefined): GroupKey {
  if (!category || !isCategory(category)) return "camps";
  return (GROUP_KEYS.find((g) => (GROUPS[g].categories as readonly string[]).includes(category)) ?? "camps") as GroupKey;
}

/** Interests stored as categories ↔ groups shown as tiles. A group is "on" if any of its categories is. */
export function groupsFromInterests(interests: string[]): GroupKey[] {
  return GROUP_KEYS.filter((g) => (GROUPS[g].categories as readonly string[]).some((c) => interests.includes(c)));
}

export function interestsFromGroups(groups: GroupKey[]): Category[] {
  return groups.flatMap((g) => [...GROUPS[g].categories]).filter((c) => c !== "other") as Category[];
}

export function categoryName(c: string | null | undefined): string {
  return c && isCategory(c) ? CATEGORIES[c].label : "Activity";
}
