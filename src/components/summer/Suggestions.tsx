"use client";
/**
 * Vista per figlio: attività che entrano nelle settimane ancora aperte, in lista e su mappa.
 * Passando sopra una card si evidenzia il punto; cliccando un punto si evidenzia la card.
 */
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { MapPin, Plus } from "lucide-react";
import type { ChildCalendar } from "@/lib/planner/family";
import { addToPlan, childSuggestions, type SuggestionView } from "@/app/actions";
import { GROUPS, groupOf } from "@/lib/domain/groups";
import { GroupIcon, btn } from "@/components/ui";
import { addDays, fmtRange, isk, isoWeekNo, weekday } from "./calendarUtils";
import { PinMap, type Pin } from "./PinMap";

export function openWeeksOf(kid: ChildCalendar): string[] {
  return [...new Set([...kid.openDays, ...kid.partialDays].map((d) => addDays(d, 1 - weekday(d))))].sort();
}

export function Suggestions({ kid, onDone }: { kid: ChildCalendar; onDone: (msg?: string) => void }) {
  const weeks = useMemo(() => openWeeksOf(kid), [kid]);
  const [data, setData] = useState<{ home: { lat: number; lng: number } | null; items: SuggestionView[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const [weekFilter, setWeekFilter] = useState<string | "all">("all");
  const [pending, start] = useTransition();
  const weeksKey = weeks.join(",");

  useEffect(() => {
    let live = true;
    childSuggestions(kid.id, weeksKey ? weeksKey.split(",") : []).then((r) => {
      if (!live) return;
      if ("error" in r) setErr(r.error);
      else setData(r);
    });
    return () => {
      live = false;
    };
  }, [kid.id, weeksKey]);

  const shown = useMemo(() => (data?.items ?? []).filter((s) => weekFilter === "all" || s.week === weekFilter), [data, weekFilter]);
  const pins: Pin[] = useMemo(() => shown.filter((s) => s.lat != null && s.lng != null).map((s) => ({ id: s.sessionId, lat: s.lat!, lng: s.lng!, label: s.title })), [shown]);
  const select = useCallback((id: number) => {
    setActive(id);
    document.getElementById(`sugg-${id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);

  if (!weeks.length) return null;
  const noLocation = shown.length - pins.length;

  return (
    <section className="rounded-3xl bg-white p-4 ring-1 ring-slate-200 sm:p-5" aria-labelledby="sugg-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="sugg-title" className="text-lg font-semibold text-slate-900">Fits {kid.nickname}’s open weeks</h2>
          <p className="text-sm text-slate-500">Checked against age, hours, trips and travel distance.</p>
        </div>
        <div className="no-scrollbar -mx-1 flex max-w-full gap-1.5 overflow-x-auto px-1">
          {["all", ...weeks].map((w) => (
            <button
              key={w}
              type="button"
              aria-pressed={weekFilter === w}
              onClick={() => setWeekFilter(w)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${weekFilter === w ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-700 ring-slate-200 hover:ring-slate-400"}`}
            >
              {w === "all" ? "All open weeks" : `Week ${isoWeekNo(w)}`}
            </button>
          ))}
        </div>
      </div>

      {err && <p className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{err}</p>}

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <ul className="max-h-[28rem] space-y-2 overflow-y-auto pr-1" aria-busy={!data && !err ? true : undefined}>
          {!data && !err && [0, 1, 2].map((i) => <li key={i} className="h-24 animate-pulse rounded-2xl bg-slate-100" />)}
          {data && !shown.length && (
            <li className="rounded-2xl bg-slate-50 p-5 text-sm text-slate-600">
              Nothing fits {weekFilter === "all" ? "the open weeks" : "this week"} with the current preferences. Try a wider travel distance or other hours in{" "}
              <Link href={`/children/${kid.id}`} className="font-semibold text-fjord-700 underline">{kid.nickname}’s preferences</Link>.
            </li>
          )}
          {shown.map((s) => {
            const g = groupOf(s.category);
            const on = s.sessionId === active;
            return (
              <li
                key={s.sessionId}
                id={`sugg-${s.sessionId}`}
                onMouseEnter={() => setActive(s.sessionId)}
                className={`rounded-2xl p-3 ring-1 transition ${on ? "bg-fjord-50/60 ring-fjord-400" : "ring-slate-200"}`}
              >
                <div className="flex gap-3">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${GROUPS[g].tint}`}><GroupIcon group={g} /></span>
                  <div className="min-w-0 flex-1">
                    <Link href={`/courses/${s.courseId}`} className="font-semibold leading-snug text-slate-900 hover:text-fjord-700">{s.title}</Link>
                    {s.subtitle && <p className="truncate text-sm text-slate-500">{s.subtitle}</p>}
                    <p className="mt-1 text-xs text-slate-600">
                      {fmtRange(s.startDate, s.endDate)} · {s.startTime}–{s.endTime} · {isk(s.priceIsk)}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500">
                      <MapPin className="h-3 w-3 shrink-0" aria-hidden />
                      {s.venue ?? s.provider ?? "Location not published"}
                      {s.travelMinutes != null ? ` · ~${s.travelMinutes} min away` : ""}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">✓ Fits week {isoWeekNo(s.week)}</span>
                      {s.interestMatch && <span className="rounded-full bg-fjord-50 px-2 py-0.5 text-[11px] font-semibold text-fjord-800">Matches interests</span>}
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">Covers {s.coversPct}%</span>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() =>
                          start(async () => {
                            const r = await addToPlan(kid.id, s.sessionId);
                            if (r && !r.ok) setErr(r.message ?? "Couldn’t add it.");
                            else onDone(r?.message);
                          })
                        }
                        className={`${btn.small} ml-auto`}
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden /> Add
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        <div className="flex min-h-72 flex-col gap-1.5">
          <div className="relative z-0 flex-1">
            <PinMap pins={pins} home={data?.home ?? null} active={active} onSelect={select} />
          </div>
          {noLocation > 0 && <p className="text-xs text-slate-500">{noLocation} {noLocation === 1 ? "activity has" : "activities have"} no published location and {noLocation === 1 ? "isn’t" : "aren’t"} on the map.</p>}
        </div>
      </div>
    </section>
  );
}
