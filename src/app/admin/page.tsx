import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { and, count, desc, eq, inArray, lt, ne, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { config } from "@/lib/config";
import { adminOpenInDev, isAdmin } from "@/lib/session";
import { ensureJobSchedules, nextRuns } from "@/lib/jobs/scheduler";
import { aiAvailable } from "@/lib/ai/client";
import { addDiscoveredSource, resolveReview, runJobNow, toggleSource, updateSchedule } from "./actions";
import { Badge, Card, Notice, Stat, btn, type Tone } from "@/components/ui";
import * as fmt from "@/lib/format";

export const metadata: Metadata = { title: "Admin" };

const RUN_TONE: Record<string, Tone> = { success: "emerald", partial: "amber", failed: "rose", skipped: "zinc", running: "sky" };
const SOURCE_TONE: Record<string, Tone> = { active: "emerald", degraded: "amber", failing: "rose", not_integrated: "slate", disabled: "zinc" };
const REVIEW_LABEL: Record<string, string> = {
  conflict: "Conflict",
  low_confidence: "Check extraction",
  validation_error: "Validation error",
  duplicate: "Possible duplicate",
  parent_report: "Parent report",
  stale: "Stale",
  extraction_error: "Failed update",
  discovered_source: "Discovered source",
  source_changed: "Source page changed",
};

export default async function AdminPage(props: PageProps<"/admin">) {
  await connection();
  if (!(await isAdmin())) redirect("/admin/login");
  const sp = await props.searchParams;
  const kindFilter = typeof sp.kind === "string" ? sp.kind : null;
  await ensureJobSchedules();
  const db = await getDb();
  const now = new Date();

  const [schedules, runs, sources, reviews, stale, extractionErrors, fetchErrors] = await Promise.all([
    db.select().from(schema.jobSchedules),
    db.select().from(schema.jobRuns).orderBy(desc(schema.jobRuns.startedAt)).limit(25),
    db.select().from(schema.sources).orderBy(schema.sources.id),
    db
      .select()
      .from(schema.reviewItems)
      .where(kindFilter ? and(eq(schema.reviewItems.state, "open"), eq(schema.reviewItems.kind, kindFilter as never)) : eq(schema.reviewItems.state, "open"))
      .orderBy(desc(schema.reviewItems.createdAt))
      .limit(60),
    db
      .select({ id: schema.courses.id, name: schema.courses.name, lastVerifiedAt: schema.courses.lastVerifiedAt, dataStatus: schema.courses.dataStatus, stale: schema.courses.stale })
      .from(schema.courses)
      .where(
        and(
          ne(schema.courses.dataStatus, "demo"),
          or(eq(schema.courses.stale, true), lt(schema.courses.lastVerifiedAt, new Date(now.getTime() - config.freshness.staleAfterHours * 3600_000))),
        ),
      )
      .limit(50),
    db.select().from(schema.extractionLogs).where(inArray(schema.extractionLogs.status, ["error", "validation_failed", "skipped"])).orderBy(desc(schema.extractionLogs.createdAt)).limit(20),
    db.select().from(schema.fetchLogs).where(inArray(schema.fetchLogs.outcome, ["error", "robots_blocked"])).orderBy(desc(schema.fetchLogs.fetchedAt)).limit(20),
  ]);
  const reviewCounts = await db.select({ kind: schema.reviewItems.kind, n: count() }).from(schema.reviewItems).where(eq(schema.reviewItems.state, "open")).groupBy(schema.reviewItems.kind);
  const lastScheduled = runs.find((r) => r.trigger === "schedule");
  const lastRunByJob = new Map<string, (typeof runs)[number]>();
  for (const r of runs) if (!lastRunByJob.has(r.jobKey)) lastRunByJob.set(r.jobKey, r);
  const openTotal = reviewCounts.reduce((a, r) => a + Number(r.n), 0);
  const failing = sources.filter((s) => s.status === "failing").length;
  const integrated = sources.filter((s) => s.enabled && s.status !== "not_integrated" && s.status !== "disabled");

  return (
    <div className="space-y-10">
      <div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Data operations</h1>
            <p className="mt-1 text-slate-600">Background jobs, source health and the human review queue.</p>
          </div>
          <Link href="/admin/ai" className={btn.primary}>✦ AI pipeline & evaluation</Link>
          <Link href="/admin/data" className={btn.secondary}>Data quality</Link>
        </div>
      </div>

      <div className="space-y-2">
        {adminOpenInDev() && <Notice tone="warn">ADMIN_PASSWORD is not set – the admin area is open because this is a development server. Set it before deploying.</Notice>}
        {!aiAvailable() && <Notice tone="info">AI is not configured (ANTHROPIC_API_KEY). Structured sources still work; unstructured pages are fetched and change-tracked but not extracted, and preference interpretation uses keyword rules.</Notice>}
        {lastScheduled ? (
          <Notice tone="info">Scheduler heartbeat: last scheduled run {fmt.ago(lastScheduled.startedAt, now)} ({lastScheduled.jobKey}).</Notice>
        ) : (
          <Notice tone="warn" title="No scheduled run recorded yet">
            Jobs only run on schedule when a scheduler is running: <code>RUN_JOBS_IN_PROCESS=true npm run dev</code> (PGlite demo), <code>npm run worker</code> (PostgreSQL), or an external cron calling <code>/api/cron/&lt;job&gt;</code>. Manual runs below work regardless.
          </Notice>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Integrated sources" value={integrated.length} hint={`${sources.length} registered in total`} />
        <Stat label="Failing sources" value={failing} tone={failing ? "bad" : "good"} />
        <Stat label="Open review items" value={openTotal} tone={openTotal ? "warn" : "good"} />
        <Stat label="Outdated listings" value={stale.length} tone={stale.length ? "warn" : "good"} hint={`> ${config.freshness.staleAfterHours} h since verification`} />
        <Stat label="Extraction problems" value={extractionErrors.length} hint="recent errors / skipped" tone={extractionErrors.some((e) => e.status === "error") ? "bad" : undefined} />
      </div>

      <section>
        <h2 className="mb-3 text-lg font-semibold text-slate-900">Scheduled jobs</h2>
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-2">Job</th><th className="px-4 py-2">Schedule (cron, Iceland time)</th><th className="px-4 py-2">Next run</th><th className="px-4 py-2">Last run</th><th className="px-4 py-2" /></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {schedules.map((j) => {
                const last = lastRunByJob.get(j.key);
                return (
                  <tr key={j.key} className="align-top">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{j.name}</p>
                      <p className="max-w-xs text-xs text-slate-500">{j.description}</p>
                    </td>
                    <td className="px-4 py-3">
                      <form action={updateSchedule} className="flex items-center gap-2">
                        <input type="hidden" name="key" value={j.key} />
                        <input name="cron" defaultValue={j.cron} className="w-32 rounded-md border-slate-300 px-2 py-1 font-mono text-xs ring-1 ring-slate-300" />
                        <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="enabled" defaultChecked={j.enabled} className="rounded border-slate-300" />on</label>
                        <button className={btn.ghost}>Save</button>
                      </form>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{j.enabled ? fmt.dateTime(nextRuns(j.cron)[0]) : "disabled"}</td>
                    <td className="px-4 py-3 text-xs">
                      {last ? (
                        <>
                          <Badge tone={RUN_TONE[last.status]}>{last.status}</Badge>
                          <p className="mt-1 text-slate-600">{fmt.ago(last.startedAt, now)} · {last.trigger}</p>
                        </>
                      ) : (
                        <span className="text-slate-400">never run</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <form action={runJobNow}>
                        <input type="hidden" name="key" value={j.key} />
                        <button className={btn.secondary}>Run now</button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold text-slate-900">Recent job runs</h2>
        <Card className="divide-y divide-slate-100 text-sm">
          {!runs.length && <p className="p-4 text-slate-500">No runs yet.</p>}
          {runs.map((r) => (
            <details key={r.id} className="px-4 py-2">
              <summary className="flex cursor-pointer flex-wrap items-center gap-2">
                <Badge tone={RUN_TONE[r.status]}>{r.status}</Badge>
                <span className="font-medium text-slate-800">{r.jobKey}</span>
                <span className="text-xs text-slate-500">#{r.id} · {r.trigger} · {fmt.dateTime(r.startedAt)}{r.finishedAt ? ` · ${Math.max(0, Math.round((r.finishedAt.getTime() - r.startedAt.getTime()) / 1000))} s` : ""}</span>
                <span className="truncate text-xs text-slate-600">{(r.error ?? r.message ?? "").split("\n")[0]}</span>
              </summary>
              <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs text-slate-700">{[r.error, r.message, r.stats ? JSON.stringify(r.stats, null, 1) : null].filter(Boolean).join("\n\n")}</pre>
            </details>
          ))}
        </Card>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold text-slate-900">Sources</h2>
        <div className="grid gap-3 lg:grid-cols-2">
          {sources.map((s) => (
            <Card key={s.id} className="p-4 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">{s.name}</p>
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="break-all text-xs text-fjord-700 underline">{s.url}</a>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Badge tone={SOURCE_TONE[s.status]}>{s.status.replace("_", " ")}</Badge>
                  <Badge>{s.accessMethod.replace("_", " ")}</Badge>
                </div>
              </div>
              {s.accessNotes && <p className="mt-2 text-xs leading-relaxed text-slate-600">{s.accessNotes}</p>}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  Last success: {fmt.ago(s.lastSuccessAt, now)}
                  {s.consecutiveFailures ? ` · ${s.consecutiveFailures} consecutive failure(s)` : ""}
                  {s.supportsAvailability ? " · availability supported" : ""}
                </span>
                <form action={toggleSource}>
                  <input type="hidden" name="id" value={s.id} />
                  <button className={btn.ghost}>{s.enabled ? "Disable" : "Enable"}</button>
                </form>
              </div>
              {s.lastError && <p className="mt-2 whitespace-pre-wrap rounded-md bg-amber-50 p-2 text-xs text-amber-900">{s.lastError}</p>}
            </Card>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-2 text-lg font-semibold text-slate-900">Review queue</h2>
          <Link href="/admin" className={`rounded-full px-3 py-1 text-xs ${!kindFilter ? "bg-fjord-700 text-white" : "bg-white ring-1 ring-slate-300"}`}>All ({openTotal})</Link>
          {reviewCounts.map((r) => (
            <Link key={r.kind} href={`/admin?kind=${r.kind}`} className={`rounded-full px-3 py-1 text-xs ${kindFilter === r.kind ? "bg-fjord-700 text-white" : "bg-white ring-1 ring-slate-300"}`}>
              {REVIEW_LABEL[r.kind] ?? r.kind} ({Number(r.n)})
            </Link>
          ))}
        </div>
        <div className="space-y-2">
          {!reviews.length && <p className="text-sm text-slate-500">Nothing to review.</p>}
          {reviews.map((r) => (
            <Card key={r.id} className="p-4 text-sm">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge tone={r.kind === "parent_report" ? "sky" : r.kind === "extraction_error" || r.kind === "validation_error" ? "rose" : r.kind === "discovered_source" ? "fjord" : "amber"}>{REVIEW_LABEL[r.kind]}</Badge>
                    <span className="text-xs text-slate-500">{fmt.ago(r.createdAt, now)}</span>
                  </div>
                  <p className="mt-1 font-medium text-slate-900">
                    {r.entity === "course" && r.entityId ? <Link className="hover:underline" href={`/courses/${r.entityId}`}>{r.title}</Link> : r.title}
                  </p>
                  {r.details && (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-xs text-fjord-700">Details</summary>
                      <pre className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-2 text-xs text-slate-700">{JSON.stringify(r.details, null, 1)}</pre>
                    </details>
                  )}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1">
                  {r.kind === "discovered_source" && (
                    <form action={addDiscoveredSource}>
                      <input type="hidden" name="id" value={r.id} />
                      <button className={btn.secondary}>Add as source</button>
                    </form>
                  )}
                  <form action={resolveReview} className="flex items-center gap-1">
                    <input type="hidden" name="id" value={r.id} />
                    <input name="note" placeholder="Note" className="w-28 rounded-md px-2 py-1 text-xs ring-1 ring-slate-300" />
                    <button name="state" value="resolved" className={btn.ghost}>Resolve</button>
                    <button name="state" value="dismissed" className={btn.danger}>Dismiss</button>
                  </form>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 text-lg font-semibold text-slate-900">Outdated listings</h2>
          <Card className="divide-y divide-slate-100 text-sm">
            {!stale.length && <p className="p-4 text-slate-500">All non-demo listings were verified within {config.freshness.staleAfterHours} h.</p>}
            {stale.map((c) => (
              <div key={c.id} className="flex justify-between gap-2 px-4 py-2">
                <Link href={`/courses/${c.id}`} className="font-medium text-slate-800 hover:underline">{c.name}</Link>
                <span className="text-xs text-slate-500">{c.stale ? "source failing · " : ""}verified {fmt.ago(c.lastVerifiedAt, now)}</span>
              </div>
            ))}
          </Card>
        </section>
        <section>
          <h2 className="mb-3 text-lg font-semibold text-slate-900">Extraction & fetch errors</h2>
          <Card className="divide-y divide-slate-100 text-xs">
            {!extractionErrors.length && !fetchErrors.length && <p className="p-4 text-sm text-slate-500">No recent errors.</p>}
            {extractionErrors.map((e) => (
              <div key={`x${e.id}`} className="px-4 py-2">
                <Badge tone={e.status === "error" ? "rose" : "zinc"}>{e.method} {e.status}</Badge> <span className="break-all text-slate-700">{e.url}</span>
                <p className="text-slate-500">{fmt.ago(e.createdAt, now)} · {e.error}</p>
              </div>
            ))}
            {fetchErrors.map((e) => (
              <div key={`f${e.id}`} className="px-4 py-2">
                <Badge tone="rose">fetch {e.outcome}</Badge> <span className="break-all text-slate-700">{e.url}</span>
                <p className="text-slate-500">{fmt.ago(e.fetchedAt, now)} · HTTP {e.statusCode ?? "—"} · {e.attempts} attempt(s) · {e.error}</p>
              </div>
            ))}
          </Card>
        </section>
      </div>
    </div>
  );
}
