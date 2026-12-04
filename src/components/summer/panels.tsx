"use client";
/** Side panel (desktop) / bottom sheet (phone) for the summer calendar. */
import { useActionState, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertTriangle, ArrowRight, CalendarCheck, CalendarPlus, Check, Clock, Download, ExternalLink, Lock, LockOpen, MapPin, Plus, Replace, Sparkles, Trash2, Wallet, X,
} from "lucide-react";
import type { CalBlock, CalItem, ChildCalendar, FamilyCalendar as Fam } from "@/lib/planner/family";
import {
  addBlock, addToPlan, confirmRegistration, deleteBlock, removeSuggestion, saveChildProfile, unlockRegistration, weekAlternatives, type ActionState, type AlternativeView,
} from "@/app/actions";
import { GROUPS, GROUP_KEYS, groupOf, groupsFromInterests, type GroupKey } from "@/lib/domain/groups";
import { AREAS, AREA_KEYS, isArea } from "@/lib/domain/areas";
import { SCHOOL_CALENDARS, holidayFromSchoolDays } from "@/lib/domain/schoolCalendars";
import { googleCalendarUrl } from "@/lib/calendarExport";
import { GroupIcon, btn, input } from "@/components/ui";
import { WD, addDays, blockStyle, fmtDay, fmtRange, isk, weekday } from "./calendarUtils";

export type Drawer =
  | { type: "item"; kid: ChildCalendar; item: CalItem }
  | { type: "block"; kid: ChildCalendar; block: CalBlock }
  | { type: "week"; kid: ChildCalendar; week: string; replace?: CalItem }
  | { type: "trip" }
  | { type: "profile"; kid: ChildCalendar }
  | null;

// ------------------------------------------------------------------ side panel / bottom sheet

export function Panel({ drawer, fam, kids, demo, onClose, onDone, setDrawer }: { drawer: NonNullable<Drawer>; fam: Fam; kids: ChildCalendar[]; demo: boolean; onClose: () => void; onDone: (msg?: string) => void; setDrawer: (d: Drawer) => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true">
      <button type="button" className="absolute inset-0 bg-slate-900/30 backdrop-blur-[1px]" aria-label="Close" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[440px] md:rounded-none md:rounded-l-3xl">
        <button type="button" onClick={onClose} className="absolute right-4 top-4 rounded-full p-2 text-slate-500 hover:bg-slate-100" aria-label="Close">
          <X className="h-5 w-5" />
        </button>
        {drawer.type === "item" && <ItemPanel kid={drawer.kid} item={drawer.item} demo={demo} onDone={onDone} onReplace={(week) => setDrawer({ type: "week", kid: drawer.kid, week, replace: drawer.item })} showKid={fam.children.length > 1} />}
        {drawer.type === "block" && <BlockPanel kid={drawer.kid} block={drawer.block} onDone={onDone} />}
        {drawer.type === "week" && <WeekPanel kid={drawer.kid} week={drawer.week} replace={drawer.replace} onDone={onDone} />}
        {drawer.type === "trip" && <TripPanel fam={fam} preselect={kids.map((k) => k.id)} onDone={onDone} />}
        {drawer.type === "profile" && <ProfilePanel kid={drawer.kid} season={fam.season} onDone={onDone} />}
      </div>
    </div>
  );
}

function ItemPanel({ kid, item, demo, onDone, onReplace, showKid }: { kid: ChildCalendar; item: CalItem; demo: boolean; onDone: (m?: string) => void; onReplace: (week: string) => void; showKid: boolean }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const run = (fn: () => Promise<ActionState>) =>
    start(async () => {
      const r = await fn();
      if (r && !r.ok) setErr(r.message ?? "Something went wrong.");
      else onDone(r?.message);
    });
  const confirmed = item.status === "registered";
  const days = item.weekdays?.length ? item.weekdays.map((d) => WD[d]).join(", ") : "Mon–Fri";
  const gcal = googleCalendarUrl({ uid: item.key, title: item.title, childName: showKid ? kid.nickname : undefined, startDate: item.startDate, endDate: item.endDate, startTime: item.startTime, endTime: item.endTime, weekdays: item.weekdays, location: item.venue });
  return (
    <div className="space-y-5 pr-8">
      <div>
        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${confirmed ? "bg-emerald-50 text-emerald-800" : item.status === "waitlisted" ? "bg-orange-50 text-orange-800" : "bg-fjord-50 text-fjord-800"}`}>
          {confirmed ? <><Lock className="h-3 w-3" /> Confirmed{demo ? " (demo)" : ""}</> : item.status === "waitlisted" ? "On the waitlist" : <><Sparkles className="h-3 w-3" /> Suggested</>}
        </span>
        <h2 className="mt-3 text-xl font-semibold leading-snug text-slate-900">{item.title}</h2>
        {item.subtitle && <p className="text-slate-500">{item.subtitle}</p>}
        {showKid && <p className="mt-1 text-sm font-medium text-slate-700">For {kid.nickname}</p>}
      </div>
      <ul className="space-y-2 text-sm text-slate-700">
        <li className="flex gap-2"><CalendarCheck className="h-4 w-4 shrink-0 text-slate-400" />{fmtRange(item.startDate, item.endDate)} · {days}</li>
        <li className="flex gap-2"><Clock className="h-4 w-4 shrink-0 text-slate-400" />{item.startTime}–{item.endTime}</li>
        {(item.provider || item.venue) && <li className="flex gap-2"><MapPin className="h-4 w-4 shrink-0 text-slate-400" />{[item.provider, item.venue].filter(Boolean).join(" · ")}</li>}
        <li className="flex gap-2"><Wallet className="h-4 w-4 shrink-0 text-slate-400" />{isk(item.priceIsk)}</li>
      </ul>
      {item.changed && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">The provider changed the dates, times or price since you added this. Check the details.</p>}
      {item.conflict && (
        <p className="flex gap-2 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{item.conflict}. Confirmed activities are never moved or removed automatically – change it here if your plans have changed.</span>
        </p>
      )}
      {err && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{err}</p>}

      {item.kind === "session" && item.sessionId && (
        <div className="space-y-2">
          {!confirmed && (
            <>
              {item.registrationUrl && (
                <a href={item.registrationUrl} target="_blank" rel="noopener noreferrer" className={`${demo ? btn.secondary : btn.primary} w-full`}>
                  {demo ? `View the original ${item.startDate.slice(0, 4)} page` : "Register on the provider’s site"} <ExternalLink className="h-4 w-4" />
                </a>
              )}
              <button type="button" disabled={pending} onClick={() => run(() => confirmRegistration(kid.id, item.sessionId!))} className={`${demo || !item.registrationUrl ? btn.primary : btn.secondary} w-full`}>
                <Check className="h-4 w-4" /> {demo ? "Mark as registered (demo)" : "I’ve registered – lock it"}
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => onReplace(item.startDate)} className={btn.secondary}>
                  <Replace className="h-4 w-4" /> Replace
                </button>
                <button type="button" disabled={pending} onClick={() => run(() => removeSuggestion(kid.id, item.sessionId!))} className={btn.secondary}>
                  <Trash2 className="h-4 w-4" /> Remove
                </button>
              </div>
            </>
          )}
          {confirmed && (
            <>
              <a href={gcal} target="_blank" rel="noopener noreferrer" className={`${btn.primary} w-full`}>
                <CalendarPlus className="h-4 w-4" /> Add to Google Calendar
              </a>
              <a href={`/summer/export?child=${kid.id}`} download className={`${btn.secondary} w-full`}>
                <Download className="h-4 w-4" /> Outlook / Apple (.ics)
              </a>
              <button type="button" disabled={pending} onClick={() => run(() => unlockRegistration(kid.id, item.sessionId!))} className={`${btn.ghost} w-full justify-center`}>
                <LockOpen className="h-4 w-4" /> Undo registration
              </button>
            </>
          )}
          {item.courseId && (
            <Link href={`/courses/${item.courseId}`} className="flex items-center justify-center gap-1 pt-2 text-sm font-semibold text-fjord-700 hover:underline">
              Activity details <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      )}
      {item.kind === "manual" && (
        <Link href={`/children/${kid.id}#own`} className={`${btn.secondary} w-full`}>Edit your own activities</Link>
      )}
    </div>
  );
}

function BlockPanel({ kid, block, onDone }: { kid: ChildCalendar; block: CalBlock; onDone: (m?: string) => void }) {
  const [pending, start] = useTransition();
  return (
    <div className="space-y-5 pr-8">
      <div>
        {(() => {
          const st = blockStyle(block.kind);
          return (
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${st.cls}`}>
              <st.icon className="h-3 w-3" /> {st.label}
            </span>
          );
        })()}
        <h2 className="mt-3 text-xl font-semibold text-slate-900">{block.title}</h2>
        <p className="mt-1 text-slate-600">{kid.nickname} · {fmtRange(block.startDate, block.endDate)}{block.allDay ? "" : ` · ${block.startTime}–${block.endTime}`}</p>
      </div>
      <p className="text-sm text-slate-600">{block.kind === "childcare_arranged" ? "This time counts as covered." : "Nothing is suggested during this time."}</p>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const fd = new FormData();
            fd.set("childId", String(kid.id));
            fd.set("id", String(block.id));
            await deleteBlock(fd);
            onDone("Removed from the calendar.");
          })
        }
        className={`${btn.secondary} w-full`}
      >
        <Trash2 className="h-4 w-4" /> Remove
      </button>
    </div>
  );
}

function WeekPanel({ kid, week, replace, onDone }: { kid: ChildCalendar; week: string; replace?: CalItem; onDone: (m?: string) => void }) {
  const [alts, setAlts] = useState<AlternativeView[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const monday = addDays(week, 1 - weekday(week));
  useEffect(() => {
    let live = true;
    weekAlternatives(kid.id, monday, replace?.sessionId ?? null).then((r) => {
      if (!live) return;
      if ("error" in r) setErr(r.error);
      else setAlts(r);
    });
    return () => {
      live = false;
    };
  }, [kid.id, monday, replace?.sessionId]);
  return (
    <div className="space-y-5">
      <div className="pr-8">
        <p className="text-sm font-medium text-slate-500">{kid.nickname} · week of {fmtRange(monday, addDays(monday, 4))}</p>
        <h2 className="mt-1 text-xl font-semibold text-slate-900">{replace ? `Instead of ${replace.title}` : "Activities that fit this week"}</h2>
        <p className="mt-1 text-sm text-slate-600">Only activities that fit around {kid.nickname}’s age, other plans and trips.</p>
      </div>
      {err && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{err}</p>}
      {!alts && !err && (
        <div className="space-y-3" aria-busy>
          {[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-100" />)}
        </div>
      )}
      {alts && !alts.length && (
        <div className="rounded-2xl bg-slate-50 p-5 text-sm text-slate-600">
          Nothing else fits this week. Try a wider travel distance or different hours in{" "}
          <Link href={`/children/${kid.id}`} className="font-semibold text-fjord-700 underline">{kid.nickname}’s preferences</Link>, or{" "}
          <Link href={`/courses?week=${monday}&age=${kid.age}`} className="font-semibold text-fjord-700 underline">browse this week</Link>.
        </div>
      )}
      <ul className="space-y-3">
        {alts?.map((a) => {
          const g = groupOf(a.category);
          return (
            <li key={a.sessionId} className="rounded-2xl p-4 ring-1 ring-slate-200">
              <div className="flex gap-3">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${GROUPS[g].tint}`}><GroupIcon group={g} /></span>
                <div className="min-w-0 flex-1">
                  <Link href={`/courses/${a.courseId}`} className="font-semibold leading-snug text-slate-900 hover:text-fjord-700">{a.title}</Link>
                  {a.subtitle && <p className="truncate text-sm text-slate-500">{a.subtitle}</p>}
                  <p className="mt-1 text-xs text-slate-600">
                    {fmtRange(a.startDate, a.endDate)} · {a.startTime}–{a.endTime} · {isk(a.priceIsk)}
                    {a.travelMinutes != null ? ` · ~${a.travelMinutes} min away` : ""}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {a.interestMatch && <span className="rounded-full bg-fjord-50 px-2 py-0.5 text-[11px] font-semibold text-fjord-800">Matches interests</span>}
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">Covers {a.coversPct}% of the week</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await addToPlan(kid.id, a.sessionId, replace?.sessionId ?? null);
                    if (r && !r.ok) setErr(r.message ?? "Couldn’t add it.");
                    else onDone(r?.message);
                  })
                }
                className={`${btn.small} mt-3 w-full`}
              >
                {replace ? <><Replace className="h-3.5 w-3.5" /> Use this instead</> : <><Plus className="h-3.5 w-3.5" /> Add to {kid.nickname}’s summer</>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const TRIP_KINDS = [
  ["vacation", "Family trip"],
  ["grandparents", "With grandparents"],
  ["no_activities", "No activities needed"],
  ["childcare_arranged", "Childcare arranged"],
  ["personal", "Other plans"],
] as const;

function TripPanel({ fam, preselect, onDone }: { fam: Fam; preselect: number[]; onDone: (m?: string) => void }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addBlock, null);
  useEffect(() => {
    if (state?.ok) onDone(state.message);
  }, [state, onDone]);
  return (
    <form action={action} className="space-y-5 pr-2">
      <h2 className="pr-8 text-xl font-semibold text-slate-900">Add a trip or other plans</h2>
      <fieldset>
        <legend className="text-sm font-medium text-slate-700">What is it?</legend>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {TRIP_KINDS.map(([k, l], i) => (
            <label key={k} className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2.5 text-sm ring-1 ring-slate-200 has-[:checked]:bg-fjord-50 has-[:checked]:ring-2 has-[:checked]:ring-fjord-600">
              <input type="radio" name="kind" value={k} defaultChecked={i === 0} className="sr-only" />
              {l}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block">
        <span className="text-sm font-medium text-slate-700">Name (optional)</span>
        <input name="title" className={`${input} mt-1`} placeholder="e.g. Trip to Spain" maxLength={80} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className="text-sm font-medium text-slate-700">From</span>
          <input type="date" name="startDate" required className={`${input} mt-1`} defaultValue={`${fam.season}-07-06`} />
        </label>
        <label>
          <span className="text-sm font-medium text-slate-700">To</span>
          <input type="date" name="endDate" required className={`${input} mt-1`} defaultValue={`${fam.season}-07-17`} />
        </label>
      </div>
      {fam.children.length > 1 && (
        <fieldset>
          <legend className="text-sm font-medium text-slate-700">Who?</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {fam.children.map((k) => (
              <label key={k.id} className="flex cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-sm ring-1 ring-slate-300 has-[:checked]:bg-slate-900 has-[:checked]:text-white has-[:checked]:ring-slate-900">
                <input type="checkbox" name="childIds" value={k.id} defaultChecked={preselect.includes(k.id)} className="sr-only" />
                {k.nickname}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {fam.children.length === 1 && <input type="hidden" name="childIds" value={fam.children[0].id} />}
      {state && !state.ok && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{state.message}</p>}
      <button disabled={pending} className={`${btn.primary} w-full`}>{pending ? "Adding…" : "Add to calendar"}</button>
      <p className="text-xs text-slate-500">Suggestions during this time are removed. Confirmed registrations stay.</p>
    </form>
  );
}

// ------------------------------------------------------------------ child profile

const TRAVEL = [15, 30, 45, null] as const;

function ProfilePanel({ kid, season, onDone }: { kid: ChildCalendar; season: number; onDone: (m?: string) => void }) {
  const [name, setName] = useState(kid.nickname);
  const [birthYear, setBirthYear] = useState(kid.birthYear);
  const [groups, setGroups] = useState<GroupKey[]>(groupsFromInterests(kid.profile.interests));
  const [area, setArea] = useState(kid.profile.homeArea ?? "");
  const [travel, setTravel] = useState<number | null>(kid.profile.maxTravelMinutes);
  const [lastDay, setLastDay] = useState(kid.lastSchoolDay);
  const [firstDay, setFirstDay] = useState(kid.firstSchoolDay);
  const [careStart, setCareStart] = useState(kid.careStart);
  const [careEnd, setCareEnd] = useState(kid.careEnd);
  const [budget, setBudget] = useState(kid.profile.budgetIsk ? String(kid.profile.budgetIsk) : "");
  const [refreshSuggestions, setRefresh] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const years = Array.from({ length: 15 }, (_, i) => season - 3 - i);
  const municipality = isArea(area) ? AREAS[area].municipality : null;
  const cal = SCHOOL_CALENDARS.find((c) => c.municipality === municipality && c.season === season && c.lastSchoolDay);
  const usingCal = cal && cal.lastSchoolDay === lastDay && (!cal.firstSchoolDay || cal.firstSchoolDay === firstDay);

  const save = () =>
    start(async () => {
      setErr(null);
      const { summerStart, summerEnd } = holidayFromSchoolDays(lastDay, firstDay);
      const r = await saveChildProfile({
        childId: kid.id,
        nickname: name,
        birthYear,
        groups,
        homeArea: area || null,
        maxTravelMinutes: travel,
        summerStart,
        summerEnd,
        careStart,
        careEnd,
        budgetIsk: budget ? Number(budget.replace(/\D/g, "")) : null,
        refreshSuggestions,
      });
      if (r && !r.ok) setErr(r.message ?? "Couldn’t save.");
      else onDone(r?.message);
    });

  return (
    <div className="space-y-6">
      <h2 className="pr-10 text-xl font-semibold text-slate-900">{kid.nickname}’s profile</h2>
      <div className="grid grid-cols-[1fr_150px] gap-3">
        <label>
          <span className="text-sm font-medium text-slate-700">Name</span>
          <input className={`${input} mt-1`} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          <span className="text-sm font-medium text-slate-700">Born</span>
          <select className={`${input} mt-1`} value={birthYear} onChange={(e) => setBirthYear(Number(e.target.value))}>
            {years.map((y) => <option key={y} value={y}>{y} · {season - y} y</option>)}
          </select>
        </label>
      </div>

      <fieldset>
        <legend className="text-sm font-medium text-slate-700">Interests</legend>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {GROUP_KEYS.map((g) => {
            const on = groups.includes(g);
            return (
              <button key={g} type="button" aria-pressed={on} onClick={() => setGroups((x) => (on ? x.filter((y) => y !== g) : [...x, g]))} className={`flex items-center gap-2 rounded-xl p-2 text-left text-sm font-medium ring-inset ${on ? "bg-fjord-50 ring-2 ring-fjord-600" : "bg-white ring-1 ring-slate-200"}`}>
                <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${GROUPS[g].tint}`}><GroupIcon group={g} className="h-4 w-4" /></span>
                {GROUPS[g].label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="space-y-3">
        <label className="block">
          <span className="text-sm font-medium text-slate-700">Home area</span>
          <select className={`${input} mt-1`} value={area} onChange={(e) => setArea(e.target.value)}>
            <option value="">Not set</option>
            {AREA_KEYS.map((k) => <option key={k} value={k}>{AREAS[k].label}</option>)}
          </select>
        </label>
        <div>
          <span className="text-sm font-medium text-slate-700">How far will you drive?</span>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {TRAVEL.map((t) => (
              <button key={String(t)} type="button" aria-pressed={travel === t} onClick={() => setTravel(t)} className={`rounded-full px-3 py-1.5 text-sm font-medium ring-1 ring-inset ${travel === t ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-700 ring-slate-300"}`}>
                {t == null ? "Any" : `${t} min`}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div>
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className="text-sm font-medium text-slate-700">Last day of school</span>
            <input type="date" className={`${input} mt-1`} value={lastDay} onChange={(e) => setLastDay(e.target.value)} />
          </label>
          <label>
            <span className="text-sm font-medium text-slate-700">First day back</span>
            <input type="date" className={`${input} mt-1`} value={firstDay} onChange={(e) => setFirstDay(e.target.value)} />
          </label>
        </div>
        {cal && !usingCal && (
          <button
            type="button"
            onClick={() => {
              setLastDay(cal.lastSchoolDay!);
              if (cal.firstSchoolDay) setFirstDay(cal.firstSchoolDay);
            }}
            className="mt-2 text-sm font-semibold text-fjord-700 underline"
          >
            Use {cal.municipality} school dates ({fmtDay(cal.lastSchoolDay!)}{cal.firstSchoolDay ? ` – ${fmtDay(cal.firstSchoolDay)}` : ""})
          </button>
        )}
        {cal && usingCal && (
          <p className="mt-2 text-xs text-slate-500">
            <Check className="mr-1 inline h-3.5 w-3.5 text-emerald-600" aria-hidden />
            {cal.municipality} school calendar{cal.note ? `. ${cal.note}` : ""}{" "}
            <a href={cal.sources[0].url} target="_blank" rel="noopener noreferrer" className="underline">Source</a>
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className="text-sm font-medium text-slate-700">Cover weekdays from</span>
          <input type="time" className={`${input} mt-1`} value={careStart} onChange={(e) => setCareStart(e.target.value)} />
        </label>
        <label>
          <span className="text-sm font-medium text-slate-700">until</span>
          <input type="time" className={`${input} mt-1`} value={careEnd} onChange={(e) => setCareEnd(e.target.value)} />
        </label>
      </div>
      <label className="block">
        <span className="text-sm font-medium text-slate-700">Budget for the summer <span className="font-normal text-slate-400">(optional)</span></span>
        <div className="relative mt-1">
          <input inputMode="numeric" className={`${input} pr-12`} placeholder="No limit" value={budget} onChange={(e) => setBudget(e.target.value.replace(/[^\d.]/g, ""))} />
          <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-500">kr.</span>
        </div>
      </label>

      <label className="flex items-start gap-2 rounded-2xl bg-slate-50 p-3 text-sm text-slate-700">
        <input type="checkbox" className="mt-0.5 rounded border-slate-300" checked={refreshSuggestions} onChange={(e) => setRefresh(e.target.checked)} />
        <span>
          <span className="font-medium text-slate-900">Update suggestions to match</span>
          <span className="block text-xs text-slate-500">Confirmed activities and trips stay as they are.</span>
        </span>
      </label>
      {err && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{err}</p>}
      <div className="flex items-center justify-between gap-3">
        <Link href={`/children/${kid.id}`} className="text-sm font-medium text-slate-600 underline">More settings</Link>
        <button type="button" onClick={save} disabled={pending || !name.trim()} className={btn.primary}>{pending ? "Saving…" : "Save"}</button>
      </div>
    </div>
  );
}
