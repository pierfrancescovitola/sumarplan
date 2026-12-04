/** `npm run curated:verify` – check every curated quote against the stored page snapshot. */
import { CURATED_2026 } from "../data/curated/summer-2026";
import { curatedToExtracted } from "@/lib/curated/types";
import { readSnapshot } from "@/lib/ingestion/snapshots";
import { validateExtractedCourse } from "@/lib/validation/checks";

let courses = 0, sessions = 0, schedulable = 0, bad = 0;
const providers = new Set<string>();
for (const page of CURATED_2026) {
  const snap = readSnapshot(page.url);
  if (!snap) { console.log(`NO SNAPSHOT ${page.url}`); bad++; continue; }
  for (const c of curatedToExtracted(page)) {
    const v = validateExtractedCourse(c, { sourceText: snap.text, season: 2026, now: new Date("2026-11-24") });
    courses++; providers.add(c.providerName);
    if (!v.ok) { bad++; console.log(`INVALID ${c.name}: ${JSON.stringify(v.issues)}`); continue; }
    for (const f of v.droppedFields) { bad++; console.log(`QUOTE NOT FOUND  ${c.name} :: ${f} :: "${c.evidence[f]?.snippet}"`); }
    for (const i of v.issues.filter((x) => x.severity === "warning" && !x.message.startsWith("Removed"))) console.log(`warn ${c.name} :: ${i.field} ${i.message}`);
    sessions += v.course!.sessions.length;
    schedulable += v.course!.sessions.filter((s) => s.startDate && s.endDate && s.startTime && s.endTime).length;
  }
}
console.log(`\n${providers.size} providers, ${courses} courses, ${sessions} sessions (${schedulable} with dates+times), ${bad} problem(s)`);
process.exit(bad ? 1 : 0);
