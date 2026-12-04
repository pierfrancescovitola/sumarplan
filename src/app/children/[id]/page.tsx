import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { eq } from "drizzle-orm";
import { ArrowLeft, Clock, Plane, Trash2 } from "lucide-react";
import { getDb, schema } from "@/db";
import { getOwnChild } from "@/lib/session";
import { loadPreferences } from "@/lib/planner/load";
import { BLOCK_KINDS } from "@/lib/domain/status";
import { aiAvailable } from "@/lib/ai/client";
import { deleteBlock, deleteChild, deleteManualActivity } from "@/app/actions";
import { Card } from "@/components/ui";
import { PreferencesEditor } from "@/components/PreferencesEditor";
import { BlockForm, EditChildForm, ManualActivityForm } from "@/components/ChildForms";
import * as fmt from "@/lib/format";

export const metadata: Metadata = { title: "Preferences" };

export default async function ChildPage(props: PageProps<"/children/[id]">) {
  await connection();
  const { id } = await props.params;
  const own = await getOwnChild(Number(id));
  if (!own) notFound();
  const { child } = own;
  const db = await getDb();
  const season = child.season;
  const prefs = await loadPreferences(db, child.id, season);
  const [prefRow] = await db.select().from(schema.preferences).where(eq(schema.preferences.childId, child.id));
  const blocks = await db.select().from(schema.calendarBlocks).where(eq(schema.calendarBlocks.childId, child.id)).orderBy(schema.calendarBlocks.startDate);
  const manual = await db.select().from(schema.manualActivities).where(eq(schema.manualActivities.childId, child.id));

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <Link href={`/summer?child=${child.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {child.nickname}’s summer
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight text-slate-900">{child.nickname}’s preferences</h1>

      <Card className="p-6">
        <EditChildForm childId={child.id} nickname={child.nickname} birthYear={child.birthYear} season={season} />
      </Card>

      <Card className="p-6">
        <PreferencesEditor childId={child.id} initial={prefs} freeText={prefRow?.freeText ?? null} aiConfigured={aiAvailable()} />
      </Card>

      <Card className="p-6">
        <h2 className="text-lg font-semibold text-slate-900">Time away</h2>
        <p className="mt-1 text-sm text-slate-600">Trips and other times when {child.nickname} doesn’t need activities.</p>
        {blocks.length > 0 && (
          <ul className="mt-4 divide-y divide-slate-100 rounded-2xl ring-1 ring-slate-200">
            {blocks.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="flex items-center gap-3">
                  {b.kind === "vacation" || b.kind === "travel" ? <Plane className="h-4 w-4 text-amber-600" aria-hidden /> : <Clock className="h-4 w-4 text-amber-600" aria-hidden />}
                  <span>
                    <span className="font-medium text-slate-900">{b.title}</span>
                    <span className="block text-slate-500">
                      {fmt.dateRange(b.startDate, b.endDate)}
                      {b.allDay ? "" : ` · ${b.startTime}–${b.endTime}`}
                      {b.title !== BLOCK_KINDS[b.kind as keyof typeof BLOCK_KINDS] ? ` · ${BLOCK_KINDS[b.kind as keyof typeof BLOCK_KINDS] ?? b.kind}` : ""}
                    </span>
                  </span>
                </span>
                <form action={deleteBlock}>
                  <input type="hidden" name="childId" value={child.id} />
                  <input type="hidden" name="id" value={b.id} />
                  <button className="rounded-full p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-700" aria-label={`Remove ${b.title}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-5">
          <BlockForm childId={child.id} season={season} />
        </div>
      </Card>

      <Card className="p-6">
        <h2 id="own" className="text-lg font-semibold text-slate-900">Your own activities</h2>
        <p className="mt-1 text-sm text-slate-600">Anything you’ve arranged yourself, like swimming lessons or a sports club.</p>
        {manual.length > 0 && (
          <ul className="mt-4 divide-y divide-slate-100 rounded-2xl ring-1 ring-slate-200">
            {manual.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span>
                  <span className="font-medium text-slate-900">{m.title}</span>
                  <span className="ml-2 text-xs text-slate-500">{m.status === "registered" ? "Registered" : "Planned"}</span>
                  <span className="block text-slate-500">{fmt.dateRange(m.startDate, m.endDate)} · {m.startTime}–{m.endTime}{m.priceIsk != null ? ` · ${fmt.isk(m.priceIsk)}` : ""}</span>
                </span>
                <form action={deleteManualActivity}>
                  <input type="hidden" name="childId" value={child.id} />
                  <input type="hidden" name="id" value={m.id} />
                  <button className="rounded-full p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-700" aria-label={`Remove ${m.title}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <details className="mt-5">
          <summary className="cursor-pointer text-sm font-semibold text-fjord-700">Add an activity</summary>
          <div className="mt-4">
            <ManualActivityForm childId={child.id} season={season} />
          </div>
        </details>
      </Card>

      <form action={deleteChild} className="border-t border-slate-200 pt-6">
        <input type="hidden" name="childId" value={child.id} />
        <button className="text-sm text-slate-500 underline hover:text-rose-700">Remove {child.nickname} and all their plans</button>
      </form>
    </div>
  );
}
