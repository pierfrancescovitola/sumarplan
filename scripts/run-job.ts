/** Run one job from the command line: `npm run job -- refresh_known` (stop `npm run dev` first when using PGlite). */
import "dotenv/config";
import { runJob } from "@/lib/jobs/run";
import { ensureJobSchedules } from "@/lib/jobs/scheduler";
import { closeDb } from "@/db";
import type { JobKey } from "@/lib/config";

async function main() {
  const [key, arg] = process.argv.slice(2);
  if (!key) {
    console.error("Usage: npm run job -- <refresh_known|check_availability|registration_window|discover_sources|gap_reminders|verify_course> [courseId]");
    process.exit(1);
  }
  await ensureJobSchedules();
  const result = await runJob(key as JobKey, "cli", arg ? { courseId: Number(arg) } : {});
  console.log(JSON.stringify(result, null, 2));
  await closeDb();
  process.exit(result.status === "failed" ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
