import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { isAdmin } from "@/lib/session";
import { Badge, Card, Notice } from "@/components/ui";
import * as fmt from "@/lib/format";

export const metadata: Metadata = { title: "Extraction detail" };

/** Highlight evidence quotes in the source text (whitespace/dash-tolerant, case-insensitive). */
function highlight(text: string, quotes: string[]) {
  const pats = [...new Set(quotes.filter((q) => q.length >= 3))]
    .sort((a, b) => b.length - a.length)
    .slice(0, 300)
    .map((q) => q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+").replace(/[-–—]/g, "[-–—]"));
  if (!pats.length) return [text];
  const re = new RegExp(`(${pats.join("|")})`, "gi");
  const parts = text.split(re);
  return parts.map((p, i) => (i % 2 === 1 ? <mark key={i} className="rounded bg-sand-200 px-0.5">{p}</mark> : p));
}

export default async function ExtractionDetail(props: PageProps<"/admin/ai/[id]">) {
  await connection();
  if (!(await isAdmin())) redirect("/admin/login");
  const { id } = await props.params;
  const db = await getDb();
  const [log] = await db.select().from(schema.extractionLogs).where(eq(schema.extractionLogs.id, Number(id)));
  if (!log) notFound();

  const courses = await db.select().from(schema.courses).where(eq(schema.courses.sourceUrl, log.url));
  const ids = courses.map((c) => c.id);
  const sessions = ids.length ? await db.select().from(schema.sessions).where(inArray(schema.sessions.courseId, ids)) : [];
  const evidence = ids.length
    ? await db.select().from(schema.fieldEvidence).where(and(eq(schema.fieldEvidence.sourceUrl, log.url)))
    : [];
  const versions = ids.length
    ? await db.select().from(schema.recordVersions).where(and(eq(schema.recordVersions.entity, "course"), inArray(schema.recordVersions.entityId, ids)))
    : [];
  const sessionVersions = sessions.length
    ? await db.select().from(schema.recordVersions).where(and(eq(schema.recordVersions.entity, "session"), inArray(schema.recordVersions.entityId, sessions.map((s) => s.id))))
    : [];
  const changes = [...versions, ...sessionVersions].filter((v) => v.before);
  const validation = log.validation as { records?: number; accepted?: number; rejected?: number; droppedFields?: number; evidenceFields?: number; details?: { name: string; ok: boolean; dropped: string[]; issues: { severity: string; field: string; message: string }[] }[] } | null;
  const source = log.sourceExcerpt ?? "";

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/ai" className="text-sm text-fjord-700 hover:underline">← AI pipeline</Link>
        <h1 className="mt-2 break-all text-2xl font-semibold text-slate-900">{log.url}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-600">
          <Badge tone="fjord">{log.method}</Badge>
          <Badge tone={log.status === "ok" ? "emerald" : log.status === "skipped" ? "zinc" : "rose"}>{log.status}</Badge>
          <span>{fmt.dateTime(log.createdAt)}</span>
          {log.model && <span>· {log.model}</span>}
          {log.inputTokens != null && <span>· {log.inputTokens} in / {log.outputTokens} out tokens</span>}
          {log.costUsd != null && <span>· ≈ ${log.costUsd.toFixed(4)}</span>}
          {log.durationMs != null && <span>· {(log.durationMs / 1000).toFixed(1)} s</span>}
        </div>
      </div>
      {log.method === "manual" && (
        <Notice tone="info">This page was extracted manually by a curator. Every value carries a verbatim quote that the validator checked against the archived page – the same rule the AI must follow.</Notice>
      )}
      {log.error && <Notice tone={log.status === "skipped" ? "info" : "error"}>{log.error}</Notice>}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-2 font-semibold text-slate-900">1 · Original unstructured source</h2>
          <p className="mb-2 text-xs text-slate-500">Highlighted text = quoted as evidence for a stored value.</p>
          <pre className="max-h-[560px] overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-800">
            {source ? highlight(source, evidence.map((e) => e.snippet ?? "")) : "(no source text stored)"}
          </pre>
        </Card>
        <Card className="p-4">
          <h2 className="mb-2 font-semibold text-slate-900">2 · Structured output {log.method === "ai" ? "(as returned by the AI)" : ""}</h2>
          <pre className="max-h-[560px] overflow-auto rounded-lg bg-slate-900 p-3 text-xs leading-relaxed text-slate-100">{log.rawOutput ? JSON.stringify(log.rawOutput, null, 1) : "(none)"}</pre>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-2 font-semibold text-slate-900">3 · Validation</h2>
          {validation ? (
            <>
              <p className="text-sm text-slate-700">
                {validation.accepted}/{validation.records} records accepted · {validation.evidenceFields} fields with verified evidence · {validation.droppedFields} values removed (quote not found)
              </p>
              <ul className="mt-2 max-h-80 space-y-1 overflow-auto text-xs">
                {validation.details?.map((d, i) => (
                  <li key={i} className={d.ok ? "text-slate-700" : "text-rose-700"}>
                    {d.ok ? "✓" : "✗"} {d.name}
                    {d.dropped.length > 0 && <span className="text-amber-700"> – removed: {d.dropped.join(", ")}</span>}
                    {d.issues.filter((x) => !x.message.startsWith("Removed")).map((x, j) => (
                      <span key={j} className="block pl-4 text-slate-500">{x.severity}: {x.field} – {x.message}</span>
                    ))}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-slate-500">Not validated (nothing was extracted).</p>
          )}
        </Card>
        <Card className="p-4">
          <h2 className="mb-2 font-semibold text-slate-900">4 · Stored evidence & detected changes</h2>
          <p className="text-sm text-slate-700">{courses.length} courses · {sessions.length} sessions in the database from this page · {evidence.length} evidence quotes</p>
          <ul className="mt-2 max-h-40 space-y-1 overflow-auto text-xs">
            {evidence.slice(0, 40).map((e) => (
              <li key={e.id}><span className="font-mono text-slate-500">{e.entity}#{e.entityId}.{e.field}</span> = {e.value} ← <span className="bg-sand-50">“{e.snippet}”</span></li>
            ))}
          </ul>
          <h3 className="mt-3 text-sm font-semibold text-slate-800">Changes since previous update ({changes.length})</h3>
          {!changes.length ? (
            <p className="text-xs text-slate-500">No changes detected – values identical to the previous import.</p>
          ) : (
            <ul className="mt-1 max-h-40 space-y-1 overflow-auto text-xs">
              {changes.map((v) => (
                <li key={v.id}>{fmt.dateTime(v.changedAt)} · {v.entity}#{v.entityId}: {Object.keys(v.after ?? {}).map((k) => `${k} ${JSON.stringify(v.before?.[k])} → ${JSON.stringify(v.after?.[k])}`).join("; ")}</li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-slate-500">Courses: {courses.slice(0, 12).map((c) => <Link key={c.id} href={`/courses/${c.id}`} className="mr-2 text-fjord-700 underline">{c.name}</Link>)}</p>
        </Card>
      </div>
    </div>
  );
}
