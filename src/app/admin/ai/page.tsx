import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { count, desc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { isAdmin } from "@/lib/session";
import { aiAvailable } from "@/lib/ai/client";
import { config } from "@/lib/config";
import { Badge, Card, Notice, Stat } from "@/components/ui";
import * as fmt from "@/lib/format";

export const metadata: Metadata = { title: "AI pipeline" };

const METHOD_LABEL: Record<string, string> = { ai: "AI extraction", manual: "Curated (manual)", structured: "Structured parser", browser: "Browser render" };
const STATUS_TONE = { ok: "emerald", error: "rose", skipped: "zinc", validation_failed: "amber" } as const;

type EvalSummary = {
  overall: { precision: number | null; recall: number | null; correct: number; wrong: number; missed: number; extra: number };
  byField: Record<string, { precision: number | null; recall: number | null }>;
  sessions: { truth: number; matched: number };
  courses: { truth: number; matched: number };
  droppedByValidator: number;
  usage: { costUsd: number; inputTokens: number; outputTokens: number };
};

export default async function AiPipelinePage() {
  await connection();
  if (!(await isAdmin())) redirect("/admin/login");
  const db = await getDb();
  const logs = await db.select().from(schema.extractionLogs).orderBy(desc(schema.extractionLogs.createdAt)).limit(200);
  const totals = await db
    .select({
      method: schema.extractionLogs.method,
      status: schema.extractionLogs.status,
      n: count(),
      inTok: sql<number>`coalesce(sum(${schema.extractionLogs.inputTokens}),0)`,
      outTok: sql<number>`coalesce(sum(${schema.extractionLogs.outputTokens}),0)`,
      cost: sql<number>`coalesce(sum(${schema.extractionLogs.costUsd}),0)`,
    })
    .from(schema.extractionLogs)
    .groupBy(schema.extractionLogs.method, schema.extractionLogs.status);
  const [lastEval] = await db.select().from(schema.evalRuns).orderBy(desc(schema.evalRuns.startedAt)).limit(1);
  const evidenceByMethod = await db.select({ m: schema.fieldEvidence.method, n: count() }).from(schema.fieldEvidence).groupBy(schema.fieldEvidence.method);
  const changes = await db.select({ n: count() }).from(schema.recordVersions).where(sql`${schema.recordVersions.before} is not null`);
  const unchangedSkips = await db.select({ n: count() }).from(schema.fetchLogs).where(eq(schema.fetchLogs.outcome, "unchanged"));

  const sum = (pred: (t: (typeof totals)[number]) => boolean, k: "n" | "inTok" | "outTok" | "cost") => totals.filter(pred).reduce((a, t) => a + Number(t[k]), 0);
  const ai = (t: (typeof totals)[number]) => t.method === "ai";
  const aiOk = sum((t) => ai(t) && t.status === "ok", "n");
  const aiFail = sum((t) => ai(t) && (t.status === "error" || t.status === "validation_failed"), "n");
  const aiSkip = sum((t) => ai(t) && t.status === "skipped", "n");
  const s = lastEval?.summary as EvalSummary | undefined;

  // latest log per URL
  const latest = new Map<string, (typeof logs)[number]>();
  for (const l of logs) if (!latest.has(`${l.url}|${l.method}`)) latest.set(`${l.url}|${l.method}`, l);

  return (
    <div className="space-y-10">
      <div>
        <Link href="/admin" className="text-sm text-fjord-700 hover:underline">← Data operations</Link>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">AI pipeline</h1>
        <p className="mt-1 max-w-3xl text-slate-600">
          How fragmented, unstructured provider pages become a reliable database the schedule optimiser can use – and how well the AI does it.
        </p>
      </div>

      <Card className="p-5">
        <ol className="grid gap-3 text-sm sm:grid-cols-5">
          {[
            ["1. Collect", "HTML pages, PDFs, JS-rendered shops (headless browser), announcements"],
            ["2. Detect change", "Content hash per page – unchanged pages never reach the AI"],
            ["3. Extract", "AI reads Icelandic text and returns structured fields, each with a verbatim quote"],
            ["4. Validate", "Quotes must appear in the page; schema & consistency checks; conflicts → review"],
            ["5. Use", "Versioned course database → deterministic optimiser → plans"],
          ].map(([t, d], i) => (
            <li key={t} className="relative rounded-xl bg-fjord-50 p-3">
              <p className="font-semibold text-fjord-900">{t}</p>
              <p className="mt-1 text-fjord-800">{d}</p>
              {i < 4 && <span className="absolute -right-2.5 top-1/2 hidden -translate-y-1/2 text-fjord-400 sm:block">→</span>}
            </li>
          ))}
        </ol>
      </Card>

      {!aiAvailable() && (
        <Notice tone="warn" title="AI is not configured on this server">
          No AI extraction has run yet. The pages below were processed by the structured parser and by manual curation (with verified quotes); pages that need AI are fetched and
          change-tracked but logged as <em>skipped</em>. Add <code>ANTHROPIC_API_KEY</code> and run <code>npm run eval:ai</code> to measure accuracy, then <em>Run now</em> on
          “Refresh known course information”.
        </Notice>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <Stat label="AI extractions OK" value={aiOk} tone={aiOk ? "good" : undefined} />
        <Stat label="AI failed" value={aiFail} tone={aiFail ? "bad" : undefined} />
        <Stat label="AI skipped" value={aiSkip} hint="no key, unchanged or budget" />
        <Stat label="Tokens used" value={`${(sum(ai, "inTok") / 1000).toFixed(1)}k / ${(sum(ai, "outTok") / 1000).toFixed(1)}k`} hint="input / output" />
        <Stat label="Est. AI cost" value={`$${sum(ai, "cost").toFixed(2)}`} hint={`list price, ${config.ai.model}`} />
        <Stat label="Unchanged fetches" value={Number(unchangedSkips[0]?.n ?? 0)} hint="AI calls avoided by change detection" />
      </div>

      <section>
        <h2 className="mb-3 text-lg font-semibold text-slate-900">Accuracy against hand-checked examples</h2>
        {!s ? (
          <Card className="p-5 text-sm text-slate-700">
            No evaluation has been run yet. <code>npm run eval:ai</code> sends the 11 archived provider pages (+3 labelled synthetic variants) to the AI and compares every field with the
            curated ground truth ({"≈"}127 sessions). Results here and in <code>reports/</code> are actual measurements, never estimates.
          </Card>
        ) : (
          <Card className="p-5">
            <p className="text-sm text-slate-600">
              Run {fmt.dateTime(lastEval!.startedAt)} · model <code>{lastEval!.model}</code> · {s.courses.matched}/{s.courses.truth} courses and {s.sessions.matched}/{s.sessions.truth} sessions matched ·{" "}
              {s.droppedByValidator} unsupported values removed by validation · cost ≈ ${s.usage.costUsd}
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              <Stat label="Field precision" value={`${s.overall.precision ?? "—"}%`} />
              <Stat label="Field recall" value={`${s.overall.recall ?? "—"}%`} />
              <Stat label="Wrong values" value={s.overall.wrong} tone={s.overall.wrong ? "warn" : "good"} />
              <Stat label="Values where curator left empty" value={s.overall.extra} hint="not stated or ambiguous on the page" />
            </div>
            <table className="mt-4 w-full text-left text-xs">
              <thead className="text-slate-500"><tr><th className="py-1">Field</th><th className="py-1 text-right">Precision</th><th className="py-1 text-right">Recall</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {Object.entries(s.byField).map(([f, m]) => (
                  <tr key={f}><td className="py-1 font-mono">{f}</td><td className="py-1 text-right tabular-nums">{m.precision ?? "—"}%</td><td className="py-1 text-right tabular-nums">{m.recall ?? "—"}%</td></tr>
                ))}
              </tbody>
            </table>
            {lastEval!.reportPath && <p className="mt-3 text-xs text-slate-500">Full report: <code>{lastEval!.reportPath.replace(process.cwd() + "/", "")}</code></p>}
          </Card>
        )}
      </section>

      <section>
        <h2 className="mb-1 text-lg font-semibold text-slate-900">Processed pages</h2>
        <p className="mb-3 text-sm text-slate-600">
          Evidence stored: {evidenceByMethod.map((e) => `${Number(e.n)} ${e.m}`).join(" · ") || "none"} · {Number(changes[0]?.n ?? 0)} detected changes recorded in the version history.
        </p>
        <Card className="divide-y divide-slate-100">
          {[...latest.values()].map((l) => {
            const v = l.validation as { records?: number; accepted?: number; droppedFields?: number; evidenceFields?: number } | null;
            return (
              <Link key={l.id} href={`/admin/ai/${l.id}`} className="flex flex-col gap-1 px-4 py-3 text-sm hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={STATUS_TONE[l.status as keyof typeof STATUS_TONE] ?? "zinc"}>{l.status}</Badge>
                    <Badge tone="fjord">{METHOD_LABEL[l.method] ?? l.method}</Badge>
                    {l.model && <span className="text-xs text-slate-500">{l.model}</span>}
                  </div>
                  <p className="mt-1 truncate text-slate-800">{l.url}</p>
                  {l.error && <p className="text-xs text-slate-500">{l.error}</p>}
                </div>
                <div className="flex shrink-0 gap-4 text-xs text-slate-600">
                  {l.coursesFound != null && <span>{l.coursesFound} courses · {l.sessionsFound ?? 0} sessions</span>}
                  {v && <span>{v.evidenceFields} evidenced fields · {v.droppedFields} dropped</span>}
                  {l.costUsd != null && <span>${l.costUsd.toFixed(3)}</span>}
                  <span>{fmt.ago(l.createdAt)}</span>
                </div>
              </Link>
            );
          })}
          {!latest.size && <p className="p-4 text-sm text-slate-500">Nothing processed yet.</p>}
        </Card>
      </section>
    </div>
  );
}
