import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { isAdmin } from "@/lib/session";
import { buildQualityReport } from "@/lib/quality/dataQuality";
import { Card, Stat } from "@/components/ui";

export const metadata: Metadata = { title: "Data quality" };

export default async function DataQualityPage() {
  await connection();
  if (!(await isAdmin())) redirect("/admin/login");
  const r = await buildQualityReport();
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  return (
    <div className="space-y-8">
      <div>
        <Link href="/admin" className="text-sm text-fjord-700 hover:underline">← Admin</Link>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">Course data quality</h1>
        <p className="mt-1 text-slate-600">What is missing or inconsistent in the course database, and whether monitoring runs at least daily. Read-only – nothing is inferred. Same content as <code>npm run data:quality</code>.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Courses" value={r.courses} />
        <Stat label="Sessions" value={r.sessions} />
        <Stat label="Schedulable" value={`${pct(r.schedulableSessions, r.sessions)}%`} hint={`${r.schedulableSessions} have dates and hours`} tone={pct(r.schedulableSessions, r.sessions) < 70 ? "warn" : "good"} />
        <Stat label="Duplicates merged" value={r.duplicatesHidden} />
      </div>
      <Card className="p-5">
        <h2 className="font-semibold text-slate-900">Completeness</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {r.coverage.map((c) => (
            <li key={c.label} className="grid grid-cols-[1fr_160px_60px] items-center gap-3">
              <span>{c.label}</span>
              <span className="h-2 rounded-full bg-slate-100"><span className="block h-2 rounded-full bg-fjord-600" style={{ width: `${pct(c.have, c.of)}%` }} /></span>
              <span className="text-right tabular-nums">{pct(c.have, c.of)}%</span>
            </li>
          ))}
        </ul>
      </Card>
      <Card className="p-5">
        <h2 className="font-semibold text-slate-900">Monitoring schedule</h2>
        <table className="mt-3 w-full text-left text-sm">
          <thead className="text-xs text-slate-500"><tr><th>Job</th><th>Cron</th><th>Daily+</th><th>Last run</th><th>Status</th></tr></thead>
          <tbody>
            {r.jobs.map((j) => (
              <tr key={j.key} className="border-t border-slate-100"><td className="py-1.5">{j.key}</td><td><code>{j.cron}</code></td><td>{j.dailyOrMore ? "yes" : "weekly"}</td><td>{j.lastRun?.slice(0, 16).replace("T", " ") ?? "never"}</td><td>{j.lastStatus ?? "—"}</td></tr>
            ))}
          </tbody>
        </table>
      </Card>
      {r.issues.map((g) => (
        <details key={g.kind} className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
          <summary className="cursor-pointer font-semibold text-slate-900">{g.kind} ({g.items.length})</summary>
          <ul className="mt-3 space-y-1 text-sm text-slate-700">
            {g.items.map((i, n) => (
              <li key={n}><Link href={`/courses/${i.courseId}`} className="font-medium text-fjord-700 hover:underline">{i.course}</Link> <span className="text-slate-500">({i.provider})</span>: {i.issue}</li>
            ))}
          </ul>
        </details>
      ))}
      <Card className="p-5">
        <h2 className="font-semibold text-slate-900">Providers that could be added</h2>
        <ul className="mt-3 space-y-1 text-sm text-slate-700">
          {r.candidates.map((c, i) => <li key={i}>{c.title}{c.url && <> – <a className="text-fjord-700 underline" href={c.url} target="_blank" rel="noopener noreferrer">{c.url}</a></>} <span className="text-slate-500">({c.via})</span></li>)}
        </ul>
      </Card>
    </div>
  );
}
