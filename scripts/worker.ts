/**
 * Standalone background worker: `npm run worker`. Use with PostgreSQL (DATABASE_URL) in
 * production so jobs run independently of the web server. JOB-2
 */
import "dotenv/config";
import { startScheduler } from "@/lib/jobs/scheduler";
import { config } from "@/lib/config";

async function main() {
  if (!config.databaseUrl) {
    console.error(
      "The standalone worker needs PostgreSQL (DATABASE_URL). With the embedded PGlite database only one process\n" +
        "can open the data directory – set RUN_JOBS_IN_PROCESS=true and run the scheduler inside `npm run dev` instead.",
    );
    process.exit(1);
  }
  await startScheduler("worker");
  console.log("Worker running. Press Ctrl+C to stop.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
