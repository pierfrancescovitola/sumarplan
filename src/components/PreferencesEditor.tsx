"use client";
/**
 * Structured preferences + optional natural-language description (PLAN-1..PLAN-3).
 * The interpretation is shown as proposed changes; nothing is applied until the parent accepts it,
 * and nothing is saved until they press Save.
 */
import { useActionState, useState, useTransition } from "react";
import { ChevronDown, Wand2 } from "lucide-react";
import { interpretAction, savePreferences, type ActionState } from "@/app/actions";
import type { Interpretation, SuggestedBlock } from "@/lib/ai/interpret";
import type { Preferences } from "@/lib/domain/preferences";
import { CATEGORIES, CATEGORY_KEYS } from "@/lib/domain/taxonomy";
import { AREAS, AREA_KEYS } from "@/lib/domain/areas";
import { BLOCK_KINDS } from "@/lib/domain/status";
import { GROUPS, GROUP_KEYS, type GroupKey } from "@/lib/domain/groups";
import { GroupIcon, btn, input } from "./ui";
import { groupIsk } from "@/lib/format";

const FIELD_LABEL: Partial<Record<keyof Preferences, string>> = {
  interests: "Interests",
  avoid: "Avoid",
  homeArea: "Home area",
  summerStart: "Summer holiday starts",
  summerEnd: "Summer holiday ends",
  careStart: "Cover from",
  careEnd: "Cover until",
  budgetIsk: "Budget",
  maxTravelMinutes: "Max travel",
  intensity: "How much to plan",
};

function show(k: keyof Preferences, v: unknown): string {
  if (Array.isArray(v)) return v.map((x) => CATEGORIES[x as keyof typeof CATEGORIES]?.label ?? x).join(", ") || "—";
  if (k === "homeArea") return v ? AREAS[v as keyof typeof AREAS]?.label ?? String(v) : "—";
  if (k === "budgetIsk") return v == null ? "No limit" : `${groupIsk(Number(v))} kr.`;
  if (k === "maxTravelMinutes") return v == null ? "Any distance" : `${v} min`;
  return v == null ? "—" : String(v);
}

const TRAVEL = [15, 30, 45, null] as const;

/** Stored dates are the holiday itself; parents enter the school days around it. */
function shift(d: string, n: number) {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}

export function PreferencesEditor({ childId, initial, freeText: initialText, aiConfigured }: { childId: number; initial: Preferences; freeText: string | null; aiConfigured: boolean }) {
  const [p, setP] = useState<Preferences>(initial);
  const [text, setText] = useState(initialText ?? "");
  const [interp, setInterp] = useState<Interpretation | null>(null);
  const [accepted, setAccepted] = useState<Record<string, boolean>>({});
  const [acceptedBlocks, setAcceptedBlocks] = useState<SuggestedBlock[]>([]);
  const [interpretedBy, setInterpretedBy] = useState<string>("");
  const [err, setErr] = useState<string | null>(null);
  const [interpreting, startInterp] = useTransition();
  const [state, save, saving] = useActionState<ActionState, FormData>(savePreferences, null);

  const set = <K extends keyof Preferences>(k: K, v: Preferences[K]) => setP((x) => ({ ...x, [k]: v }));
  const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const groupOn = (g: GroupKey) => (GROUPS[g].categories as readonly string[]).some((c) => p.interests.includes(c));
  const toggleGroup = (g: GroupKey) => {
    const cats = (GROUPS[g].categories as readonly string[]).filter((c) => c !== "other");
    if (groupOn(g)) set("interests", p.interests.filter((c) => !cats.includes(c)));
    else {
      set("interests", [...new Set([...p.interests, ...cats])]);
      set("avoid", p.avoid.filter((c) => !cats.includes(c)));
    }
  };

  const runInterpret = () =>
    startInterp(async () => {
      setErr(null);
      const r = await interpretAction(childId, text);
      if ("error" in r && !("changes" in r)) {
        setErr(r.error);
        return;
      }
      const i = r as Interpretation;
      setInterp(i);
      setAccepted(Object.fromEntries(Object.keys(i.changes).map((k) => [k, true])));
      setAcceptedBlocks(i.blocks);
    });

  const applyInterpretation = () => {
    if (!interp) return;
    const next = { ...p };
    for (const [k, v] of Object.entries(interp.changes)) if (accepted[k]) (next as Record<string, unknown>)[k] = v;
    setP(next);
    setInterpretedBy(interp.by);
    setInterp(null);
  };

  return (
    <form action={save} className="space-y-8">
      <input type="hidden" name="childId" value={childId} />
      <input type="hidden" name="prefs" value={JSON.stringify(p)} />
      <input type="hidden" name="freeText" value={text} />
      <input type="hidden" name="interpretedBy" value={interpretedBy} />
      <input type="hidden" name="acceptedBlocks" value={JSON.stringify(acceptedBlocks.length && !interp ? acceptedBlocks : [])} />

      <section>
        <h3 className="font-semibold text-slate-900">Interests</h3>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {GROUP_KEYS.map((g) => {
            const on = groupOn(g);
            return (
              <button key={g} type="button" aria-pressed={on} onClick={() => toggleGroup(g)} className={`flex items-center gap-2.5 rounded-2xl p-2.5 text-left text-sm font-semibold ring-inset transition ${on ? "bg-fjord-50 ring-2 ring-fjord-600" : "bg-white ring-1 ring-slate-200 hover:ring-slate-400"}`}>
                <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${GROUPS[g].tint}`}><GroupIcon group={g} className="h-4 w-4" /></span>
                {GROUPS[g].label}
              </button>
            );
          })}
        </div>
        <details className="group mt-3">
          <summary className="inline-flex cursor-pointer items-center gap-1 text-sm font-medium text-fjord-700">
            Fine-tune activities <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
          </summary>
          <p className="mt-2 text-xs text-slate-500">Tap to prefer · tap ✕ to avoid.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {CATEGORY_KEYS.filter((k) => k !== "other").map((k) => {
              const on = p.interests.includes(k);
              const off = p.avoid.includes(k);
              return (
                <span key={k} className={`inline-flex items-center overflow-hidden rounded-full text-sm ring-1 ring-inset ${on ? "bg-fjord-700 text-white ring-fjord-700" : off ? "bg-rose-50 text-rose-700 ring-rose-200 line-through" : "bg-white text-slate-700 ring-slate-300"}`}>
                  <button type="button" className="px-3 py-1" onClick={() => { set("interests", toggle(p.interests, k)); set("avoid", p.avoid.filter((x) => x !== k)); }}>
                    {CATEGORIES[k].label}
                  </button>
                  <button type="button" aria-label={`Avoid ${CATEGORIES[k].label}`} className="border-l border-current/20 px-2 py-1 opacity-60 hover:opacity-100" onClick={() => { set("avoid", toggle(p.avoid, k)); set("interests", p.interests.filter((x) => x !== k)); }}>
                    ✕
                  </button>
                </span>
              );
            })}
          </div>
        </details>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <h3 className="font-semibold text-slate-900 sm:col-span-2">Dates & hours</h3>
        <label>
          <span className="text-sm font-medium text-slate-700">Last day of school</span>
          <input type="date" className={`${input} mt-1`} value={shift(p.summerStart, -1)} onChange={(e) => e.target.value && set("summerStart", shift(e.target.value, 1))} />
        </label>
        <label>
          <span className="text-sm font-medium text-slate-700">First day back</span>
          <input type="date" className={`${input} mt-1`} value={shift(p.summerEnd, 1)} onChange={(e) => e.target.value && set("summerEnd", shift(e.target.value, -1))} />
        </label>
        <label>
          <span className="text-sm font-medium text-slate-700">Cover weekdays from</span>
          <input type="time" className={`${input} mt-1`} value={p.careStart} onChange={(e) => set("careStart", e.target.value)} />
        </label>
        <label>
          <span className="text-sm font-medium text-slate-700">until</span>
          <input type="time" className={`${input} mt-1`} value={p.careEnd} onChange={(e) => set("careEnd", e.target.value)} />
        </label>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <h3 className="font-semibold text-slate-900 sm:col-span-2">Location & budget</h3>
        <label>
          <span className="text-sm font-medium text-slate-700">Home area</span>
          <select className={`${input} mt-1`} value={p.homeArea ?? ""} onChange={(e) => set("homeArea", e.target.value || null)}>
            <option value="">Not set</option>
            {AREA_KEYS.map((k) => <option key={k} value={k}>{AREAS[k].label}</option>)}
          </select>
        </label>
        <div>
          <span className="text-sm font-medium text-slate-700">How far will you drive?</span>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {TRAVEL.map((t) => (
              <button key={String(t)} type="button" aria-pressed={p.maxTravelMinutes === t} onClick={() => set("maxTravelMinutes", t)} className={`rounded-full px-3 py-2 text-sm font-medium ring-1 ring-inset ${p.maxTravelMinutes === t ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-700 ring-slate-300"}`}>
                {t == null ? "Any" : `${t} min`}
              </button>
            ))}
          </div>
        </div>
        <label>
          <span className="text-sm font-medium text-slate-700">Budget for the summer <span className="font-normal text-slate-400">(optional)</span></span>
          <div className="relative mt-1">
            <input inputMode="numeric" className={`${input} pr-12`} placeholder="No limit" value={p.budgetIsk ?? ""} onChange={(e) => set("budgetIsk", e.target.value === "" ? null : Math.max(0, Number(e.target.value.replace(/\D/g, ""))))} />
            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-500">kr.</span>
          </div>
        </label>
        <label>
          <span className="text-sm font-medium text-slate-700">How much to plan</span>
          <select className={`${input} mt-1`} value={p.intensity} onChange={(e) => set("intensity", e.target.value as Preferences["intensity"])}>
            <option value="full">Every week I need covered</option>
            <option value="some">Some weeks</option>
            <option value="light">Just a few highlights</option>
          </select>
        </label>
      </section>

      <details className="group rounded-2xl bg-slate-50 p-4">
        <summary className="flex cursor-pointer items-center justify-between text-sm font-semibold text-slate-800">
          More options <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
        </summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label>
            <span className="text-sm font-medium text-slate-700">Max weeks of the same activity</span>
            <input type="number" min={1} max={12} className={`${input} mt-1`} value={p.maxWeeksSameCategory} onChange={(e) => set("maxWeeksSameCategory", Math.min(12, Math.max(1, Number(e.target.value) || 1)))} />
          </label>
          <label className="flex items-start gap-2 pt-7 text-sm text-slate-700">
            <input type="checkbox" className="mt-0.5 rounded border-slate-300" checked={p.includeUnknownAvailability} onChange={(e) => set("includeUnknownAvailability", e.target.checked)} />
            Suggest activities whose availability isn’t published
          </label>
        </div>
      </details>

      <details className="group rounded-2xl bg-fjord-50/70 p-4">
        <summary className="flex cursor-pointer items-center justify-between text-sm font-semibold text-fjord-900">
          <span className="inline-flex items-center gap-2"><Wand2 className="h-4 w-4" /> Describe the summer in your own words</span>
          <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
        </summary>
        <textarea
          rows={5}
          className={`${input} mt-3`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="E.g. “She loves horses and drawing but not football. We’re abroad 5–19 July. We need care 8:30–16:00 and live in Vesturbær.”"
        />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <button type="button" className={btn.secondary} onClick={runInterpret} disabled={interpreting || !text.trim()}>
            {interpreting ? "Reading…" : "Fill in the form"}
          </button>
          <span className="text-xs text-fjord-800">{aiConfigured ? "You review every change before it’s used." : "Uses simple keyword matching – review the result."}</span>
        </div>
        {err && <p className="mt-2 text-sm text-rose-700">{err}</p>}
        {interp && (
          <div className="mt-4 rounded-xl bg-white p-4 ring-1 ring-slate-200">
            <p className="text-sm font-semibold text-slate-900">Suggested changes</p>
            {interp.error && <p className="mt-1 text-xs text-amber-700">{interp.error}</p>}
            {Object.keys(interp.changes).length === 0 && interp.blocks.length === 0 && <p className="mt-2 text-sm text-slate-600">Nothing could be recognised.</p>}
            <ul className="mt-2 space-y-1.5 text-sm">
              {(Object.entries(interp.changes) as [keyof Preferences, unknown][]).map(([k, v]) => (
                <li key={k}>
                  <label className="flex items-start gap-2">
                    <input type="checkbox" className="mt-0.5 rounded border-slate-300" checked={!!accepted[k]} onChange={(e) => setAccepted((a) => ({ ...a, [k]: e.target.checked }))} />
                    <span>
                      <span className="font-medium">{FIELD_LABEL[k] ?? k}:</span> <span className="text-slate-500 line-through">{show(k, p[k])}</span> → <span className="text-fjord-800">{show(k, v)}</span>
                    </span>
                  </label>
                </li>
              ))}
              {interp.blocks.map((b, i) => (
                <li key={`b${i}`}>
                  <label className="flex items-start gap-2">
                    <input type="checkbox" className="mt-0.5 rounded border-slate-300" checked={acceptedBlocks.includes(b)} onChange={(e) => setAcceptedBlocks((x) => (e.target.checked ? [...x, b] : x.filter((y) => y !== b)))} />
                    <span><span className="font-medium">Time away:</span> {BLOCK_KINDS[b.kind] ?? b.title} {b.startDate} – {b.endDate}</span>
                  </label>
                </li>
              ))}
            </ul>
            {interp.notes.length > 0 && (
              <ul className="mt-3 space-y-1 text-xs text-slate-500">
                {interp.notes.map((n, i) => <li key={i}>• {n}</li>)}
              </ul>
            )}
            <div className="mt-3 flex gap-2">
              <button type="button" className={btn.primary} onClick={applyInterpretation}>Apply</button>
              <button type="button" className={btn.ghost} onClick={() => { setInterp(null); setAcceptedBlocks([]); }}>Discard</button>
            </div>
          </div>
        )}
        {acceptedBlocks.length > 0 && !interp && (
          <p className="mt-3 text-sm text-slate-700">{acceptedBlocks.length} period(s) of time away will be added when you save.</p>
        )}
      </details>

      <div className="sticky bottom-20 flex items-center gap-3 rounded-2xl bg-white/90 py-2 backdrop-blur md:bottom-4">
        <button className={btn.primary} disabled={saving}>{saving ? "Saving…" : "Save preferences"}</button>
        {state?.message && <p className={`text-sm ${state.ok ? "text-emerald-700" : "text-rose-700"}`} role="status">{state.message}</p>}
      </div>
    </form>
  );
}
