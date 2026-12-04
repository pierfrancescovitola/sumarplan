/** Structured scheduling preferences (PLAN-1). Shared by the form, the AI interpreter and the optimiser. */
import { z } from "zod";
import { CATEGORY_KEYS } from "./taxonomy";
import { AREA_KEYS } from "./areas";

const time = z.string().regex(/^\d{2}:\d{2}$/);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const PreferencesSchema = z.object({
  interests: z.array(z.enum(CATEGORY_KEYS as [string, ...string[]])).default([]),
  avoid: z.array(z.enum(CATEGORY_KEYS as [string, ...string[]])).default([]),
  homeArea: z.enum(AREA_KEYS as [string, ...string[]]).nullable().default(null),
  summerStart: isoDate,
  summerEnd: isoDate,
  /** Hours the family needs the child looked after on weekdays */
  careStart: time.default("08:30"),
  careEnd: time.default("16:00"),
  /** Total budget for the summer in ISK; null = no limit given */
  budgetIsk: z.number().int().nonnegative().nullable().default(null),
  /** Maximum one-way travel time from home in minutes */
  maxTravelMinutes: z.number().int().positive().nullable().default(30),
  /** "full" = aim to fill childcare hours, "some" = a few weeks of activities, "light" = occasional */
  intensity: z.enum(["full", "some", "light"]).default("full"),
  /** Maximum number of weeks with the same category, to encourage variety */
  maxWeeksSameCategory: z.number().int().min(1).max(12).default(3),
  includeUnknownAvailability: z.boolean().default(true),
});

export type Preferences = z.infer<typeof PreferencesSchema>;

/** Typical capital-area school summer holiday (early June – late August), used as the form default. */
export function defaultSummerWindow(season: number) {
  return { summerStart: `${season}-06-08`, summerEnd: `${season}-08-21` };
}

export function defaultPreferences(season: number): Preferences {
  return PreferencesSchema.parse(defaultSummerWindow(season));
}
