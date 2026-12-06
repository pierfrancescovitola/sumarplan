"use client";
/**
 * The family summer calendar: one unified calendar with confirmed and suggested activities, time
 * away, public holidays, school milestones and open time. Desktop: week rows × Mon–Fri columns.
 * Phone: a week-by-week agenda designed for tapping.
 */
import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarCheck, Check, Download, GraduationCap, Hourglass, Lock, Pencil, Plane, Plus, School, Sparkles, X } from "lucide-react";
import type { CalBlock, CalItem, ChildCalendar, FamilyCalendar as Fam } from "@/lib/planner/family";
import { fillGapsAction } from "@/app/actions";
import { GROUPS } from "@/lib/domain/groups";
import { GroupIcon, btn } from "@/components/ui";
import { HOLIDAY_NAME, addDays, blockStyle, dayRun, fmtDay, fmtRange, isk, isoWeekNo, laneModel, type LaneModel } from "./calendarUtils";
import { Panel, type Drawer } from "./panels";
import { SeasonStrip } from "./SeasonStrip";
import { Suggestions } from "./Suggestions";

export function FamilyCalendar({ fam, selected, demo, notice }: { fam: Fam; selected: number | "all"; demo: boolean; notice: string | null }) {
  const kids = selected === "all" ? fam.children : fam.children.filter((c) => c.id === selected);
  const [drawer, setDrawer] = useState<Drawer>(null);
  const [toast, setToast] = useState<string | null>(notice);
  const [confirmedOnly, setConfirmedOnly] = useState(false);
  const [filling, startFill] = useTransition();
  const holidays = useMemo(() => new Set(fam.holidays), [fam.holidays]);
  const multi = kids.length > 1;

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(t);
  }, [toast]);

  const confirmed = kids.flatMap((k) => k.items.filter((i) => i.status === "registered"));
  const suggested = kids.flatMap((k) => k.items.filter((i) => i.status === "planned"));
  const openDays = kids.reduce((s, k) => s + k.openDays.length, 0);
  const openWeeks = new Set(kids.flatMap((k) => k.openDays.map((d) => addDays(d, 1 - (new Date(`${d}T12:00:00Z`).getUTCDay() || 7))))).size;
  const canFill = kids.some((k) => k.openDays.length || k.partialDays.length);
  const cost = kids.reduce(
    (a, k) => ({ conf: a.conf + k.costs.confirmedIsk, confU: a.confU + k.costs.confirmedUnknown, est: a.est + k.costs.estimatedIsk, estU: a.estU + k.costs.estimatedUnknown }),
    { conf: 0, confU: 0, est: 0, estU: 0 },
  );
  const conflicts = kids.flatMap((k) => k.items.filter((i) => i.conflict));
  const exportHref = `/summer/export${selected === "all" ? "" : `?child=${selected}`}`;
  const optionsChild = selected === "all" ? fam.children[0]?.id : selected;
  const openProfile = (kid: ChildCalendar) => setDrawer({ type: "profile", kid });

  return (
    <div className="space-y-6">
      {/* ---------- children + actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0">
          {fam.children.length > 1 && <KidPill href="/summer?child=all" active={selected === "all"}>Everyone</KidPill>}
          {fam.children.map((k) =>
            selected === k.id ? (
              <button key={k.id} type="button" onClick={() => openProfile(k)} className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white" aria-label={`Edit ${k.nickname}’s profile`}>
                {k.nickname} <span className="font-normal opacity-70">· {k.age}</span> <Pencil className="h-3.5 w-3.5 opacity-80" aria-hidden />
              </button>
            ) : (
              <KidPill key={k.id} href={`/summer?child=${k.id}`} active={false}>
                {k.nickname} <span className="font-normal opacity-70">· {k.age}</span>
              </KidPill>
            ),
          )}
          <Link href="/plan" className="inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-2 text-sm font-medium text-fjord-700 hover:bg-fjord-50">
            <Plus className="h-4 w-4" aria-hidden /> Add child
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <button
            type="button"
            disabled={filling || !canFill}
            onClick={() => startFill(async () => setToast((await fillGapsAction(kids.map((k) => k.id))).message))}
            className={`${btn.primary} col-span-2 sm:col-span-1`}
          >
            <Sparkles className="h-4 w-4" aria-hidden /> {filling ? "Finding activities…" : "Fill open weeks"}
          </button>
          <button type="button" onClick={() => setDrawer({ type: "trip" })} className={btn.secondary}>
            <Plane className="h-4 w-4" aria-hidden /> Add trip
          </button>
          {optionsChild && <Link href={`/summer/options?child=${optionsChild}`} className={btn.secondary}>Compare plans</Link>}
          <details className="group relative col-span-2 sm:col-span-1">
            <summary className={`${btn.secondary} w-full cursor-pointer`}>
              <Download className="h-4 w-4" aria-hidden /> Export
            </summary>
            <div className="absolute right-0 z-30 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-xl">
              {confirmed.length ? (
                <>
                  <p className="font-semibold text-slate-900">Add confirmed activities to your calendar</p>
                  <p className="mt-1 text-slate-600">{confirmed.length} confirmed {confirmed.length === 1 ? "activity" : "activities"}. Works with Google Calendar, Outlook and Apple Calendar.</p>
                  <a href={exportHref} download className={`${btn.primary} mt-3 w-full`}>
                    <CalendarCheck className="h-4 w-4" aria-hidden /> Download calendar file
                  </a>
                </>
              ) : (
                <p className="text-slate-600">Nothing confirmed yet. Once you mark an activity as registered, you can add it to your own calendar.</p>
              )}
            </div>
          </details>
        </div>
      </div>

      {/* ---------- overview */}
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Summary label="Still open" value={openDays ? `${openDays} weekdays` : "Nothing"} sub={openDays ? `in ${openWeeks} ${openWeeks === 1 ? "week" : "weeks"}` : "Every week is covered"} />
        <Summary label="Suggested" value={`${suggested.length}`} sub={suggested.length === 1 ? "activity to decide on" : "activities to decide on"} />
        <Summary label="Confirmed cost" value={isk(cost.conf)} sub={`${confirmed.length} registered`} incomplete={cost.confU} />
        <Summary label="Estimated total" value={isk(cost.est)} sub="Confirmed + suggested" incomplete={cost.estU} />
      </dl>

      {/* ---------- panoramica dell'estate: una striscia per figlio */}
      {multi ? (
        <div className="space-y-4 rounded-3xl bg-white p-4 ring-1 ring-slate-200 sm:p-5">
          {kids.map((k) => <SeasonStrip key={k.id} kid={k} weeks={fam.weeks} holidays={holidays} onOpen={setDrawer} compact />)}
        </div>
      ) : (
        kids[0] && (
          <>
            <SeasonStrip kid={kids[0]} weeks={fam.weeks} holidays={holidays} onOpen={setDrawer} />
            {/* key: ricarica i suggerimenti quando il piano del figlio cambia */}
            <Suggestions key={`${kids[0].id}:${kids[0].items.map((i) => i.key).join(",")}`} kid={kids[0]} onDone={(m) => m && setToast(m)} />
          </>
        )
      )}

      {conflicts.length > 0 && (
        <div className="flex items-start gap-2 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-900 ring-1 ring-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            {conflicts.length === 1 ? "One confirmed activity clashes" : `${conflicts.length} confirmed activities clash`} with other plans:{" "}
            {conflicts.map((c) => `${c.title} (${c.conflict})`).join("; ")}.
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Legend />
        <div className="inline-flex rounded-full bg-white p-1 text-sm ring-1 ring-slate-200" role="group" aria-label="Show">
          {[false, true].map((v) => (
            <button key={String(v)} type="button" aria-pressed={confirmedOnly === v} onClick={() => setConfirmedOnly(v)} className={`rounded-full px-3 py-1 font-medium ${confirmedOnly === v ? "bg-slate-900 text-white" : "text-slate-600"}`}>
              {v ? "Confirmed only" : "Everything"}
            </button>
          ))}
        </div>
      </div>

      {/* ---------- desktop / tablet: week grid */}
      <div className="hidden rounded-3xl bg-white ring-1 ring-slate-200 md:block">
        <div className="sticky top-16 z-10 grid grid-cols-[112px_1fr] rounded-t-3xl border-b border-slate-100 bg-white/95 px-4 py-2 text-xs font-medium text-slate-500 backdrop-blur">
          <span />
          <div className={multi ? "grid grid-cols-[72px_1fr]" : ""}>
            {multi && <span />}
            <div className="grid grid-cols-5 gap-1">
              {["Mon", "Tue", "Wed", "Thu", "Fri"].map((d) => <span key={d} className="px-1">{d}</span>)}
            </div>
          </div>
        </div>
        <ol>
          {fam.weeks.map((w) => (
            <li key={w} className="grid grid-cols-[112px_1fr] gap-2 border-b border-slate-100 px-4 py-3 last:border-0">
              <WeekLabel week={w} kids={kids} />
              <div className="space-y-1.5">
                {kids.map((k) => (
                  <Lane key={k.id} kid={k} model={laneModel(k, w, holidays, confirmedOnly)} week={w} showName={multi} onOpen={setDrawer} onProfile={() => openProfile(k)} />
                ))}
              </div>
            </li>
          ))}
        </ol>
      </div>

      {/* ---------- phone: agenda */}
      <ol className="space-y-3 md:hidden">
        {fam.weeks.map((w) => (
          <li key={w} className="rounded-3xl bg-white p-4 ring-1 ring-slate-200">
            <WeekLabel week={w} kids={kids} inline />
            <div className="mt-3 space-y-3">
              {kids.map((k) => (
                <Agenda key={k.id} kid={k} model={laneModel(k, w, holidays, confirmedOnly)} week={w} showName={multi} onOpen={setDrawer} onProfile={() => openProfile(k)} />
              ))}
            </div>
          </li>
        ))}
      </ol>

      {drawer && <Panel drawer={drawer} fam={fam} kids={kids} demo={demo} onClose={() => setDrawer(null)} onDone={(m) => { setDrawer(null); if (m) setToast(m); }} setDrawer={setDrawer} />}

      {toast && (
        <div role="status" className="fixed inset-x-4 bottom-24 z-50 mx-auto flex max-w-md items-start gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-sm text-white shadow-xl md:bottom-8">
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden />
          <span className="flex-1">{toast}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss"><X className="h-4 w-4" /></button>
        </div>
      )}
    </div>
  );
}

function KidPill({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} scroll={false} aria-current={active ? "true" : undefined} className={`inline-flex shrink-0 items-center gap-1 rounded-full px-4 py-2 text-sm font-semibold ring-1 ring-inset transition ${active ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-700 ring-slate-200 hover:ring-slate-400"}`}>
      {children}
    </Link>
  );
}

function Summary({ label, value, sub, incomplete }: { label: string; value: string; sub: string; incomplete?: number }) {
  return (
    <div className="rounded-2xl bg-white px-4 py-3 ring-1 ring-slate-200">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-1 text-lg font-semibold tabular-nums text-slate-900 sm:text-xl">
        {value}
        {incomplete ? <span className="ml-0.5 text-amber-600" title="Some prices aren’t published">*</span> : null}
      </dd>
      <dd className="text-xs text-slate-500">{incomplete ? <span className="text-amber-700">+ {incomplete} without a published price</span> : sub}</dd>
    </div>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600">
      <span className="flex items-center gap-1.5"><span className="flex h-4 w-6 items-center justify-center rounded bg-fjord-700"><Lock className="h-2.5 w-2.5 text-white" /></span>Confirmed</span>
      <span className="flex items-center gap-1.5"><span className="h-4 w-6 rounded border border-dashed border-slate-400 bg-sky-50" />Suggested</span>
      <span className="flex items-center gap-1.5"><span className="hatched h-4 w-6 rounded bg-amber-50 ring-1 ring-amber-200" />Trip</span>
      <span className="flex items-center gap-1.5"><span className="h-4 w-6 rounded bg-violet-50 ring-1 ring-violet-200" />Other plans</span>
      <span className="flex items-center gap-1.5"><span className="h-4 w-6 rounded bg-sand-100" />Public holiday</span>
      <span className="flex items-center gap-1.5"><span className="h-4 w-6 rounded border border-dashed border-slate-300 bg-white" />Open</span>
    </div>
  );
}

/** Week label with school milestones (last day of school / first day back). */
function WeekLabel({ week, kids, inline }: { week: string; kids: ChildCalendar[]; inline?: boolean }) {
  const fri = addDays(week, 4);
  const marks = new Map<string, string[]>();
  for (const k of kids) {
    for (const [d, label] of [[k.lastSchoolDay, "Last day of school"], [k.firstSchoolDay, "School starts"]] as const) {
      if (d >= week && d <= fri) marks.set(`${label} ${fmtDay(d, { weekday: "short", day: "numeric", month: "short" })}`, [...(marks.get(`${label} ${fmtDay(d, { weekday: "short", day: "numeric", month: "short" })}`) ?? []), k.nickname]);
    }
  }
  const multi = kids.length > 1;
  return (
    <div className={inline ? "flex flex-wrap items-baseline gap-x-2 gap-y-1" : ""}>
      <p className="text-sm font-semibold text-slate-900">{fmtRange(week, fri)}</p>
      <p className="text-xs text-slate-400">Week {isoWeekNo(week)}</p>
      {[...marks].map(([text, who]) => (
        <p key={text} className="mt-1 inline-flex items-center gap-1 rounded-full bg-fjord-50 px-2 py-0.5 text-[11px] font-semibold text-fjord-800">
          {text.startsWith("Last") ? <GraduationCap className="h-3 w-3" aria-hidden /> : <School className="h-3 w-3" aria-hidden />}
          {text}
          {multi && who.length < kids.length ? ` · ${who.join(", ")}` : ""}
        </p>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ desktop lane (one child × one week)

function Lane({ kid, model, week, showName, onOpen, onProfile }: { kid: ChildCalendar; model: LaneModel; week: string; showName: boolean; onOpen: (d: Drawer) => void; onProfile: () => void }) {
  const bars: { key: string; from: number; to: number; node: React.ReactNode }[] = [
    ...model.items.map((x) => ({ key: x.item.key, from: x.from, to: x.to, node: <ItemBar item={x.item} onClick={() => onOpen({ type: "item", kid, item: x.item })} /> })),
    ...model.blocks.map((x) => ({ key: `b${x.block.id}`, from: x.from, to: x.to, node: <BlockBar block={x.block} onClick={() => onOpen({ type: "block", kid, block: x.block })} /> })),
    ...model.open.map((r) => ({
      key: `o${r.from}`,
      ...r,
      node: (
        <button type="button" onClick={() => onOpen({ type: "week", kid, week })} className="flex h-9 w-full items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 bg-white px-2 text-xs font-medium text-fjord-700 transition hover:border-fjord-400 hover:bg-fjord-50">
          <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden /> <span className="truncate">Find activities</span>
        </button>
      ),
    })),
    ...model.partial.map((r) => ({
      key: `p${r.from}`,
      ...r,
      node: (
        <button type="button" onClick={() => onOpen({ type: "week", kid, week })} className="flex h-6 w-full items-center justify-center gap-1 rounded-md border border-dashed border-slate-200 px-2 text-[11px] font-medium text-slate-500 transition hover:border-fjord-300 hover:text-fjord-700">
          <Plus className="h-3 w-3 shrink-0" aria-hidden /> <span className="truncate">Part of the day still open</span>
        </button>
      ),
    })),
  ].sort((a, b) => a.from - b.from);

  return (
    <div className={showName ? "grid grid-cols-[72px_1fr] items-start gap-2" : ""}>
      {showName && (
        <button type="button" onClick={onProfile} className="truncate pt-2 text-left text-xs font-semibold text-slate-600 hover:text-fjord-700 hover:underline" title={`${kid.nickname}’s profile`}>
          {kid.nickname}
        </button>
      )}
      <div className="relative">
        <div className="absolute inset-0 grid grid-cols-5 gap-1" aria-hidden>
          {model.days.map((d, i) => {
            const hol = model.holidays.includes(i);
            const ms = model.milestones.find((m) => m.idx === i);
            return (
              <div key={d} className={`rounded-lg ${!model.inWindow[i] ? "bg-slate-50" : hol ? "bg-sand-100" : "bg-slate-50/40"} ${ms ? "ring-1 ring-inset ring-fjord-200" : ""}`}>
                {hol && <span className="block truncate px-1.5 pt-0.5 text-[10px] font-medium text-sand-500">{HOLIDAY_NAME(d)}</span>}
                {ms && <span className="block truncate px-1.5 pt-0.5 text-[10px] font-semibold text-fjord-700">{ms.kind === "last" ? "Last school day" : "School starts"}</span>}
              </div>
            );
          })}
        </div>
        <div className="relative grid min-h-9 grid-flow-row-dense grid-cols-5 gap-1 py-0.5">
          {bars.map((b) => (
            <div key={b.key} style={{ gridColumn: `${b.from + 1} / ${b.to + 2}` }} className="min-w-0">
              {b.node}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function itemClasses(item: CalItem) {
  const g = GROUPS[item.group];
  if (item.status === "registered") return `${g.solid} text-white shadow-sm`;
  if (item.status === "waitlisted") return "border border-dashed border-orange-400 bg-white text-orange-900";
  return `border border-dashed border-slate-400 ${g.tint}`;
}

function ItemIcon({ item }: { item: CalItem }) {
  if (item.status === "registered") return <Lock className="h-3 w-3 shrink-0" aria-label="Confirmed" />;
  if (item.status === "waitlisted") return <Hourglass className="h-3 w-3 shrink-0" aria-label="Waitlist" />;
  return <GroupIcon group={item.group} className="h-3.5 w-3.5 shrink-0" />;
}

function ItemBar({ item, onClick }: { item: CalItem; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={`${item.title} · ${item.startTime}–${item.endTime}`}
      className={`flex h-9 w-full items-center gap-1.5 rounded-lg px-2 text-left text-xs font-medium transition hover:brightness-95 ${itemClasses(item)} ${item.conflict ? "ring-2 ring-rose-500 ring-offset-1" : ""}`}
    >
      <ItemIcon item={item} />
      <span className="truncate">{item.title}</span>
      <span className="ml-auto hidden shrink-0 opacity-75 xl:inline">{item.startTime}–{item.endTime}</span>
      {item.conflict && <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-label={item.conflict} />}
      {item.changed && <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400" aria-label="Changed by provider" />}
    </button>
  );
}

function BlockBar({ block, onClick }: { block: CalBlock; onClick: () => void }) {
  const st = blockStyle(block.kind);
  return (
    <button type="button" onClick={onClick} className={`flex h-9 w-full items-center gap-1.5 rounded-lg px-2 text-left text-xs font-medium ring-1 ring-inset hover:brightness-95 ${st.cls}`}>
      <st.icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span className="truncate">{block.title}</span>
      {!block.allDay && <span className="ml-auto shrink-0 opacity-75">{block.startTime}–{block.endTime}</span>}
    </button>
  );
}

// ------------------------------------------------------------------ phone agenda (one child × one week)

function Agenda({ kid, model, week, showName, onOpen, onProfile }: { kid: ChildCalendar; model: LaneModel; week: string; showName: boolean; onOpen: (d: Drawer) => void; onProfile: () => void }) {
  type Row = { key: string; from: number; node: React.ReactNode };
  const rows: Row[] = [
    ...model.items.map((x) => ({
      key: x.item.key,
      from: x.from,
      node: (
        <button type="button" title={`${x.item.title} · ${x.item.startTime}–${x.item.endTime}`} onClick={() => onOpen({ type: "item", kid, item: x.item })} className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left ${itemClasses(x.item)} ${x.item.conflict ? "ring-2 ring-rose-500" : ""}`}>
          <ItemIcon item={x.item} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{x.item.title}</span>
            <span className="block text-xs opacity-80">{dayRun(x.from, x.to)} · {x.item.startTime}–{x.item.endTime}{x.item.status === "registered" ? "" : " · suggested"}</span>
          </span>
          {x.item.conflict && <AlertTriangle className="h-4 w-4 shrink-0" aria-label={x.item.conflict} />}
        </button>
      ),
    })),
    ...model.blocks.map((x) => {
      const st = blockStyle(x.block.kind);
      return {
        key: `b${x.block.id}`,
        from: x.from,
        node: (
          <button type="button" onClick={() => onOpen({ type: "block", kid, block: x.block })} className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left ring-1 ring-inset ${st.cls}`}>
            <st.icon className="h-4 w-4 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{x.block.title}</span>
              <span className="block text-xs opacity-80">{dayRun(x.from, x.to)}</span>
            </span>
          </button>
        ),
      };
    }),
    ...model.holidays.map((i) => ({
      key: `h${i}`,
      from: i,
      node: <p className="rounded-2xl bg-sand-100 px-3 py-2 text-xs font-medium text-sand-500">{dayRun(i, i)} · {HOLIDAY_NAME(model.days[i])} (public holiday)</p>,
    })),
    ...model.open.map((r) => ({
      key: `o${r.from}`,
      from: r.from,
      node: (
        <button type="button" onClick={() => onOpen({ type: "week", kid, week })} className="flex w-full items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300 px-3 py-2.5 text-left">
          <span className="text-sm text-slate-600">{dayRun(r.from, r.to)} open</span>
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-fjord-700"><Plus className="h-4 w-4" aria-hidden /> Find activities</span>
        </button>
      ),
    })),
    ...model.partial.map((r) => ({
      key: `p${r.from}`,
      from: r.from,
      node: (
        <button type="button" onClick={() => onOpen({ type: "week", kid, week })} className="flex w-full items-center justify-between gap-3 px-1 text-left text-xs text-slate-500">
          <span>{dayRun(r.from, r.to)}: part of the day still open</span>
          <span className="font-semibold text-fjord-700">Find</span>
        </button>
      ),
    })),
  ].sort((a, b) => a.from - b.from);

  if (!rows.length && !showName) return <p className="text-sm text-slate-400">Outside the summer holiday</p>;
  return (
    <div className="space-y-1.5">
      {showName && (
        <button type="button" onClick={onProfile} className="text-xs font-semibold text-slate-600 underline-offset-2 hover:underline">
          {kid.nickname}
        </button>
      )}
      {rows.length ? rows.map((r) => <div key={r.key}>{r.node}</div>) : <p className="text-sm text-slate-400">Outside the summer holiday</p>}
    </div>
  );
}
