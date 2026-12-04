/**
 * Season mode. Parents can switch between:
 *  - the historical demonstration (config.demoSeason, e.g. 2026): real courses from last summer,
 *    clearly labelled, never bookable – registration can only be simulated;
 *  - the upcoming season (config.planningSeason, e.g. 2027): only current, confirmed information.
 */
import { cookies } from "next/headers";
import { config } from "@/lib/config";

export const SEASON_COOKIE = "sp_season";

export type SeasonMode = { season: number; historical: boolean };

export function modeFor(season: number): SeasonMode {
  return { season, historical: season < config.planningSeason };
}

export function allowedSeasons(): number[] {
  return [config.demoSeason, config.planningSeason];
}

export async function getSeasonMode(): Promise<SeasonMode> {
  const raw = Number((await cookies()).get(SEASON_COOKIE)?.value);
  return modeFor(allowedSeasons().includes(raw) ? raw : config.planningSeason);
}

/** Which listings belong to a season's catalogue. The demo shows only that summer's archived listings. */
export function catalogueStatuses(mode: SeasonMode): ("verified" | "unverified" | "demo" | "historical")[] {
  return mode.historical ? ["historical"] : ["verified", "unverified", "demo"];
}
