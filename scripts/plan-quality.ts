/**
 * Recommendation quality check on the real summer 2026 data (no AI, no network).
 * Runs realistic family profiles through all six strategies and reports what a parent would care
 * about: coverage, repeats of the same course, interest match, cost, open weeks and how different
 * the plans really are.   npm run plans:quality
 */
import { getDb, closeDb } from "@/db";
import { loadCandidates } from "@/lib/planner/load";
import { generatePlans } from "@/lib/optimizer/solver";
import { PreferencesSchema } from "@/lib/domain/preferences";
import { AREAS } from "@/lib/domain/areas";
import type { OptimizerInput } from "@/lib/optimizer/types";

const PERSONAS = [
  { name: "8 y, Garðabær, arts + nature, trip 13–24 Jul", birthYear: 2018, area: "gardabaer", interests: ["arts", "crafts", "nature", "horse_riding", "sailing"], blocks: [["2026-07-13", "2026-07-24"]] },
  { name: "7 y, Seltjarnarnes, sports", birthYear: 2019, area: "seltjarnarnes", interests: ["football", "handball", "gymnastics", "multisport", "swimming"], blocks: [] },
  { name: "10 y, Kópavogur, tennis + chess, budget 150.000 kr.", birthYear: 2016, area: "kopavogur", interests: ["tennis", "chess", "science_tech"], blocks: [], budget: 150000 },
  { name: "6 y, Reykjavík 107, no interests set", birthYear: 2020, area: "rvk-107", interests: [], blocks: [["2026-07-06", "2026-07-17"]] },
] as const;

async function main() {
  const db = await getDb();
  const candidates = await loadCandidates(db, 2026);
  for (const p of PERSONAS) {
    const a = AREAS[p.area];
    const input: OptimizerInput = {
      season: 2026,
      historicalDemo: true,
      child: { birthYear: p.birthYear, grade: null, home: { lat: a.lat, lng: a.lng } },
      preferences: PreferencesSchema.parse({ interests: p.interests, homeArea: p.area, summerStart: "2026-06-11", summerEnd: "2026-08-23", careStart: "08:30", careEnd: "16:00", maxTravelMinutes: 30, budgetIsk: "budget" in p ? p.budget : null }),
      candidates,
      fixed: [],
      blocks: p.blocks.map(([s, e], i) => ({ id: i, title: "Trip", kind: "vacation", startDate: s, endDate: e, allDay: true, startTime: null, endTime: null, countsAsCovered: false })),
      notInterested: [],
    };
    const plans = generatePlans(input);
    console.log(`\n## ${p.name}`);
    console.log("strategy       | cover | items | courses | max same course | interest | cost        | open periods");
    for (const pl of plans) {
      const byCourse = new Map<number, number>();
      for (const i of pl.items) byCourse.set(i.courseId!, (byCourse.get(i.courseId!) ?? 0) + 1);
      console.log(
        `${pl.strategy.padEnd(14)} | ${String(pl.totals.coveragePct).padStart(5)} | ${String(pl.items.length).padStart(5)} | ${String(byCourse.size).padStart(7)} | ${String(Math.max(0, ...byCourse.values())).padStart(15)} | ${String(pl.totals.interestMatchPct ?? "—").padStart(8)} | ${pl.totals.costIsk.toLocaleString("is-IS").padStart(11)} | ${pl.gaps.length}`,
      );
    }
    const sets = plans.map((pl) => new Set(pl.items.map((i) => i.sessionId)));
    const identical: string[] = [];
    for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) {
      if (sets[i].size === sets[j].size && [...sets[i]].every((x) => sets[j].has(x))) identical.push(`${plans[i].strategy}=${plans[j].strategy}`);
    }
    console.log(`identical plans: ${identical.length ? identical.join(", ") : "none"}; distinct plans: ${new Set(plans.map((pl) => pl.items.map((i) => i.sessionId).sort().join())).size}/6`);
  }
  await closeDb();
}
main();
