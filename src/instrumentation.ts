/**
 * Starts the in-process scheduler when RUN_JOBS_IN_PROCESS=true (local demo with embedded PGlite).
 * In production, run `npm run worker` or call /api/cron/<job> from an external cron instead. JOB-2
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.RUN_JOBS_IN_PROCESS !== "true") return;
  const { startScheduler } = await import("@/lib/jobs/scheduler");
  await startScheduler("in-process");
}
