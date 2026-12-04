/**
 * Recurring scheduler (JOB-1, JOB-2). Schedules live in the job_schedules table (seeded from
 * env defaults) and are re-read every minute, so changes made in the admin UI apply without a restart.
 * Runs in the standalone worker (`npm run worker`) or, for the single-process PGlite demo,
 * inside the Next.js server (RUN_JOBS_IN_PROCESS=true). Independent of web traffic either way.
 */
import { Cron } from "croner";
import { getDb, schema } from "@/db";
import { config, defaultJobSchedules, type JobKey } from "@/lib/config";
import { runJob, recoverInterruptedRuns } from "./run";

export async function ensureJobSchedules() {
  const db = await getDb();
  for (const j of defaultJobSchedules) {
    await db
      .insert(schema.jobSchedules)
      .values({ key: j.key, name: j.name, cron: j.cron, description: j.description })
      .onConflictDoNothing({ target: schema.jobSchedules.key });
  }
}

export function isValidCron(expr: string): boolean {
  try {
    new Cron(expr, { paused: true, timezone: config.timezone }).stop();
    return true;
  } catch {
    return false;
  }
}

export function nextRuns(expr: string, n = 1): Date[] {
  try {
    const c = new Cron(expr, { paused: true, timezone: config.timezone });
    const out = c.nextRuns(n);
    c.stop();
    return out;
  } catch {
    return [];
  }
}

const g = globalThis as unknown as { __sumarplanScheduler?: { started: boolean; jobs: Map<string, { cron: string; job: Cron }> } };

export async function startScheduler(label: string) {
  g.__sumarplanScheduler ??= { started: false, jobs: new Map() };
  const state = g.__sumarplanScheduler;
  if (state.started) return;
  state.started = true;
  await ensureJobSchedules();
  await recoverInterruptedRuns();

  const sync = async () => {
    const db = await getDb();
    const rows = await db.select().from(schema.jobSchedules);
    for (const r of rows) {
      const current = state.jobs.get(r.key);
      if (!r.enabled || !isValidCron(r.cron)) {
        current?.job.stop();
        state.jobs.delete(r.key);
        continue;
      }
      if (current && current.cron === r.cron) continue;
      current?.job.stop();
      const job = new Cron(r.cron, { timezone: config.timezone, protect: true, name: `sumarplan:${r.key}` }, async () => {
        await runJob(r.key as JobKey, "schedule");
      });
      state.jobs.set(r.key, { cron: r.cron, job });
      console.log(`[scheduler:${label}] ${r.key} → "${r.cron}" (next: ${job.nextRun()?.toISOString() ?? "never"})`);
    }
  };
  await sync();
  new Cron("* * * * *", { timezone: config.timezone, protect: true }, () => void sync());
  console.log(`[scheduler:${label}] started (${state.jobs.size} job(s) active, timezone ${config.timezone})`);
}
