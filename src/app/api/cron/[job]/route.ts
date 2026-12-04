/**
 * HTTP trigger for hosted cron services (e.g. Vercel Cron, GitHub Actions, cron-job.org).
 *   GET/POST /api/cron/refresh_known   with header  Authorization: Bearer <CRON_SECRET>
 * Disabled unless CRON_SECRET is set.
 */
import { type NextRequest } from "next/server";
import { config, defaultJobSchedules, type JobKey } from "@/lib/config";
import { runJob } from "@/lib/jobs/run";

const ALLOWED = new Set<string>(defaultJobSchedules.map((j) => j.key));

async function handle(req: NextRequest, ctx: RouteContext<"/api/cron/[job]">) {
  const { job } = await ctx.params;
  if (!config.jobs.cronSecret) return Response.json({ error: "Cron endpoint disabled (CRON_SECRET not set)." }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${config.jobs.cronSecret}`) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!ALLOWED.has(job)) return Response.json({ error: "Unknown job" }, { status: 404 });
  const result = await runJob(job as JobKey, "cron_http");
  return Response.json(result, { status: result.status === "failed" ? 500 : 200 });
}

export const GET = handle;
export const POST = handle;
