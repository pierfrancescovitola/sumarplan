"use client";
import { useMemo, useState, useTransition } from "react";
import { ArrowLeft, ArrowRight, Plane, Plus, Sparkles, Trash2, X } from "lucide-react";
import { addChildToFamily, createFamilyPlan, type WizardPayload } from "@/app/actions";
import { GROUPS, GROUP_KEYS, type GroupKey } from "@/lib/domain/groups";
import { GroupIcon, btn, input } from "@/components/ui";
import { SCHOOL_CALENDARS, holidayFromSchoolDays } from "@/lib/domain/schoolCalendars";
import { Check } from "lucide-react";

type Kid = { name: string; birthYear: number | ""; groups: GroupKey[] };
type Week = { value: string; label: string };

const TRAVEL = [
  { v: 15, l: "15 min" },
  { v: 30, l: "30 min" },
  { v: 45, l: "45 min" },
  { v: null, l: "Any distance" },
];

export function PlanWizard(props: {
  season: number;
  demo: boolean;
  addMode: boolean;
  areas: { key: string; label: string; municipality: string }[];
  weeks: Week[];
  defaults: { lastSchoolDay: string; firstSchoolDay: string };
}) {
  const { season, addMode } = props;
  const steps = addMode ? ["Child", "Interests"] : ["Children", "Interests", "Your summer"];
  const [step, setStep] = useState(0);
  const [kids, setKids] = useState<Kid[]>([{ name: "", birthYear: "", groups: [] }]);
  const [area, setArea] = useState("");
  const [travel, setTravel] = useState<number | null>(30);
  const [lastDay, setLastDay] = useState(props.defaults.lastSchoolDay);
  const [firstDay, setFirstDay] = useState(props.defaults.firstSchoolDay);
  const { summerStart, summerEnd } = holidayFromSchoolDays(lastDay, firstDay);
  const municipality = props.areas.find((a) => a.key === area)?.municipality ?? null;
  const cal = SCHOOL_CALENDARS.find((c) => c.municipality === municipality && c.season === season && c.lastSchoolDay);
  const usingCal = !!cal && cal.lastSchoolDay === lastDay && (!cal.firstSchoolDay || cal.firstSchoolDay === firstDay);
  const chooseArea = (key: string) => {
    setArea(key);
    const m = props.areas.find((a) => a.key === key)?.municipality;
    const c = SCHOOL_CALENDARS.find((x) => x.municipality === m && x.season === season && x.lastSchoolDay);
    if (c) {
      setLastDay(c.lastSchoolDay!);
      if (c.firstSchoolDay) setFirstDay(c.firstSchoolDay);
    }
  };
  const [careStart, setCareStart] = useState("08:30");
  const [careEnd, setCareEnd] = useState("16:00");
  const [offWeeks, setOffWeeks] = useState<string[]>([]);
  const [trips, setTrips] = useState<{ title: string; startDate: string; endDate: string }[]>([]);
  const [budget, setBudget] = useState("");
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const years = useMemo(() => Array.from({ length: 15 }, (_, i) => season - 3 - i), [season]);
  const weeks = props.weeks.filter((w) => w.value >= addDaysIso(summerStart, -4) && w.value <= summerEnd);

  const kidsValid = kids.every((k) => k.name.trim() && k.birthYear);
  const canNext = step === 0 ? kidsValid : true;

  const update = (i: number, patch: Partial<Kid>) => setKids((ks) => ks.map((k, j) => (j === i ? { ...k, ...patch } : k)));
  const toggleGroup = (i: number, g: GroupKey) => update(i, { groups: kids[i].groups.includes(g) ? kids[i].groups.filter((x) => x !== g) : [...kids[i].groups, g] });

  const submit = () =>
    start(async () => {
      setError(null);
      const children = kids.map((k) => ({ name: k.name.trim(), birthYear: Number(k.birthYear), groups: k.groups }));
      const r = addMode
        ? await addChildToFamily(children[0])
        : await createFamilyPlan({
            children,
            area: area || null,
            maxTravelMinutes: area ? travel : null,
            summerStart,
            summerEnd,
            careStart,
            careEnd,
            offWeeks,
            trips: trips.filter((t) => t.startDate && t.endDate),
            budgetIsk: budget ? Number(budget.replace(/\D/g, "")) : null,
          } satisfies WizardPayload);
      if (r && !r.ok) setError(r.message);
    });

  const last = step === steps.length - 1;

  return (
    <div className="mx-auto max-w-2xl">
      <ol className="mb-8 flex items-center gap-2" aria-label="Progress">
        {steps.map((s, i) => (
          <li key={s} className="flex flex-1 flex-col gap-1.5">
            <span className={`h-1.5 rounded-full ${i <= step ? "bg-fjord-700" : "bg-slate-200"}`} />
            <span className={`text-xs font-medium ${i === step ? "text-slate-900" : "text-slate-400"}`}>{s}</span>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <section>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">{addMode ? "Add a child" : "Who are we planning for?"}</h1>
          <p className="mt-2 text-slate-600">A first name or nickname is enough.</p>
          <div className="mt-8 space-y-3">
            {kids.map((k, i) => (
              <div key={i} className="flex flex-col gap-3 rounded-3xl bg-white p-4 ring-1 ring-slate-200 sm:flex-row sm:items-end">
                <label className="flex-1">
                  <span className="text-sm font-medium text-slate-700">Name</span>
                  <input className={`${input} mt-1`} value={k.name} maxLength={30} placeholder="e.g. Sóla" onChange={(e) => update(i, { name: e.target.value })} autoFocus={i === kids.length - 1} />
                </label>
                <label className="sm:w-56">
                  <span className="text-sm font-medium text-slate-700">Born</span>
                  <select className={`${input} mt-1`} value={k.birthYear} onChange={(e) => update(i, { birthYear: e.target.value ? Number(e.target.value) : "" })}>
                    <option value="">Year of birth</option>
                    {years.map((y) => (
                      <option key={y} value={y}>
                        {y} · turns {season - y}
                      </option>
                    ))}
                  </select>
                </label>
                {kids.length > 1 && (
                  <button type="button" onClick={() => setKids((ks) => ks.filter((_, j) => j !== i))} className="self-end rounded-full p-2.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label={`Remove ${k.name || "child"}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
          {!addMode && (
            <button type="button" onClick={() => setKids((ks) => [...ks, { name: "", birthYear: "", groups: [] }])} className={`${btn.ghost} mt-3`}>
              <Plus className="h-4 w-4" /> Add another child
            </button>
          )}
        </section>
      )}

      {step === 1 && (
        <section>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">What do they love?</h1>
          <p className="mt-2 text-slate-600">Pick as many as you like – or skip to see a bit of everything.</p>
          <div className="mt-8 space-y-8">
            {kids.map((k, i) => (
              <div key={i}>
                {kids.length > 1 && <p className="mb-3 font-semibold text-slate-900">{k.name}</p>}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {GROUP_KEYS.map((g) => {
                    const on = k.groups.includes(g);
                    return (
                      <button
                        key={g}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleGroup(i, g)}
                        className={`flex items-center gap-3 rounded-2xl p-3 text-left ring-inset transition ${on ? "bg-fjord-50 ring-2 ring-fjord-600" : "bg-white ring-1 ring-slate-200 hover:ring-slate-400"}`}
                      >
                        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${GROUPS[g].tint}`}>
                          <GroupIcon group={g} />
                        </span>
                        <span className="text-sm font-semibold text-slate-900">{GROUPS[g].label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {step === 2 && !addMode && (
        <section className="space-y-8">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Your summer</h1>
            <p className="mt-2 text-slate-600">Change anything that’s different for your family.</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              <span className="text-sm font-medium text-slate-700">Where do you live?</span>
              {!area && <span className="ml-1 text-xs text-slate-400">so we only suggest activities nearby</span>}
              <select className={`${input} mt-1`} value={area} onChange={(e) => chooseArea(e.target.value)}>
                <option value="">Choose your area</option>
                {props.areas.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}
              </select>
            </label>
            <fieldset disabled={!area} className="disabled:opacity-50">
              <legend className="text-sm font-medium text-slate-700">How far will you drive?</legend>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {TRAVEL.map((t) => (
                  <button key={t.l} type="button" onClick={() => setTravel(t.v)} aria-pressed={travel === t.v} className={`rounded-full px-3 py-2 text-sm font-medium ring-1 ring-inset ${travel === t.v ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-700 ring-slate-300"}`}>
                    {t.l}
                  </button>
                ))}
              </div>
            </fieldset>
            <label>
              <span className="text-sm font-medium text-slate-700">Last day of school</span>
              <input type="date" className={`${input} mt-1`} value={lastDay} min={`${season}-05-01`} max={`${season}-07-31`} onChange={(e) => setLastDay(e.target.value)} />
            </label>
            <label>
              <span className="text-sm font-medium text-slate-700">First day back</span>
              <input type="date" className={`${input} mt-1`} value={firstDay} min={`${season}-07-01`} max={`${season}-09-30`} onChange={(e) => setFirstDay(e.target.value)} />
            </label>
            {cal && (
              <p className="-mt-2 text-xs text-slate-500 sm:col-span-2">
                {usingCal ? (
                  <>
                    <Check className="mr-1 inline h-3.5 w-3.5 text-emerald-600" aria-hidden />
                    {cal.municipality} school calendar{cal.note ? `. ${cal.note}` : ""}{" "}
                    <a href={cal.sources[0].url} target="_blank" rel="noopener noreferrer" className="underline">Source</a>
                  </>
                ) : (
                  <button type="button" className="font-semibold text-fjord-700 underline" onClick={() => chooseArea(area)}>
                    Use {cal.municipality} school dates
                  </button>
                )}
              </p>
            )}
            <label>
              <span className="text-sm font-medium text-slate-700">Cover weekdays from</span>
              <input type="time" className={`${input} mt-1`} value={careStart} onChange={(e) => setCareStart(e.target.value)} />
            </label>
            <label>
              <span className="text-sm font-medium text-slate-700">until</span>
              <input type="time" className={`${input} mt-1`} value={careEnd} onChange={(e) => setCareEnd(e.target.value)} />
            </label>
          </div>

          <div>
            <p className="text-sm font-medium text-slate-700">Which weeks do you need activities?</p>
            <p className="text-xs text-slate-500">Tap a week to turn it off.</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {weeks.map((w) => {
                const off = offWeeks.includes(w.value);
                return (
                  <button
                    key={w.value}
                    type="button"
                    aria-pressed={!off}
                    onClick={() => setOffWeeks((o) => (off ? o.filter((x) => x !== w.value) : [...o, w.value]))}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset ${off ? "bg-white text-slate-400 line-through ring-slate-200" : "bg-fjord-50 text-fjord-900 ring-fjord-200"}`}
                  >
                    {w.label.replace("Week of ", "")}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-sm font-medium text-slate-700">Family trips</p>
            <div className="mt-2 space-y-2">
              {trips.map((t, i) => (
                <div key={i} className="flex flex-wrap items-end gap-2 rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                  <Plane className="mb-3 h-4 w-4 text-amber-600" aria-hidden />
                  <label className="min-w-32 flex-1">
                    <span className="text-xs text-slate-500">Name (optional)</span>
                    <input className={`${input} mt-0.5`} value={t.title} placeholder="Trip abroad" onChange={(e) => setTrips((ts) => ts.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
                  </label>
                  <label>
                    <span className="text-xs text-slate-500">From</span>
                    <input type="date" className={`${input} mt-0.5`} value={t.startDate} onChange={(e) => setTrips((ts) => ts.map((x, j) => (j === i ? { ...x, startDate: e.target.value, endDate: x.endDate < e.target.value ? e.target.value : x.endDate } : x)))} />
                  </label>
                  <label>
                    <span className="text-xs text-slate-500">To</span>
                    <input type="date" className={`${input} mt-0.5`} value={t.endDate} min={t.startDate} onChange={(e) => setTrips((ts) => ts.map((x, j) => (j === i ? { ...x, endDate: e.target.value } : x)))} />
                  </label>
                  <button type="button" onClick={() => setTrips((ts) => ts.filter((_, j) => j !== i))} className="mb-1 rounded-full p-2 text-slate-400 hover:bg-slate-100" aria-label="Remove trip">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setTrips((ts) => [...ts, { title: "", startDate: `${season}-07-06`, endDate: `${season}-07-17` }])} className={`${btn.ghost} mt-2`}>
              <Plus className="h-4 w-4" /> Add a trip
            </button>
          </div>

          <div>
            {!more ? (
              <button type="button" onClick={() => setMore(true)} className="text-sm font-medium text-slate-600 underline">
                Set a budget (optional)
              </button>
            ) : (
              <label className="block max-w-xs">
                <span className="text-sm font-medium text-slate-700">Budget per child for the summer</span>
                <div className="relative mt-1">
                  <input inputMode="numeric" className={`${input} pr-12`} placeholder="No limit" value={budget} onChange={(e) => setBudget(e.target.value.replace(/[^\d.]/g, ""))} />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-500">kr.</span>
                </div>
              </label>
            )}
          </div>
        </section>
      )}

      {error && <p className="mt-6 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</p>}

      <div className="mt-10 flex items-center justify-between border-t border-slate-200 pt-6">
        {step > 0 ? (
          <button type="button" onClick={() => setStep(step - 1)} className={btn.ghost}>
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
        ) : (
          <span />
        )}
        {last ? (
          <button type="button" onClick={submit} disabled={pending || !kidsValid || (!addMode && !area)} title={!addMode && !area ? "Choose where you live" : undefined} className={`${btn.primary} px-6 py-3 text-base`}>
            <Sparkles className="h-4 w-4" /> {pending ? "Building your plan…" : addMode ? "Add and plan" : "Create my summer plan"}
          </button>
        ) : (
          <button type="button" onClick={() => setStep(step + 1)} disabled={!canNext} className={`${btn.primary} px-6 py-3 text-base`}>
            {step === 1 && kids.every((k) => !k.groups.length) ? "Skip" : "Continue"} <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}

function addDaysIso(d: string, n: number) {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
