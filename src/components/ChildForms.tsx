"use client";
import { useActionState, useState } from "react";
import { addBlock, addManualActivity, updateChild, type ActionState } from "@/app/actions";
import { btn, input } from "./ui";

function Result({ state }: { state: ActionState }) {
  if (!state?.message) return null;
  return <p className={`text-sm ${state.ok ? "text-emerald-700" : "text-rose-700"}`} role="status">{state.message}</p>;
}

export function EditChildForm({ childId, nickname, birthYear, season }: { childId: number; nickname: string; birthYear: number; season: number }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(updateChild, null);
  const years = Array.from({ length: 15 }, (_, i) => season - 3 - i);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-[1fr_220px_auto] sm:items-end">
      <input type="hidden" name="childId" value={childId} />
      <label>
        <span className="text-sm font-medium text-slate-700">Name</span>
        <input name="nickname" defaultValue={nickname} maxLength={30} required className={`${input} mt-1`} />
      </label>
      <label>
        <span className="text-sm font-medium text-slate-700">Born</span>
        <select name="birthYear" defaultValue={birthYear} className={`${input} mt-1`}>
          {years.map((y) => <option key={y} value={y}>{y} · turns {season - y}</option>)}
        </select>
      </label>
      <button className={btn.secondary} disabled={pending}>Save</button>
      <div className="sm:col-span-3"><Result state={state} /></div>
    </form>
  );
}

const KINDS = [
  ["vacation", "Family trip"],
  ["grandparents", "With grandparents"],
  ["no_activities", "No activities needed"],
  ["childcare_arranged", "Childcare arranged"],
  ["personal", "Other"],
] as const;

export function BlockForm({ childId, season }: { childId: number; season: number }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addBlock, null);
  const [partial, setPartial] = useState(false);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="childId" value={childId} />
      <div className="flex flex-wrap gap-2">
        {KINDS.map(([k, l], i) => (
          <label key={k} className="cursor-pointer rounded-full px-3 py-1.5 text-sm ring-1 ring-slate-300 has-[:checked]:bg-slate-900 has-[:checked]:text-white has-[:checked]:ring-slate-900">
            <input type="radio" name="kind" value={k} defaultChecked={i === 0} className="sr-only" />
            {l}
          </label>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label>
          <span className="text-sm font-medium text-slate-700">Name <span className="font-normal text-slate-400">(optional)</span></span>
          <input name="title" className={`${input} mt-1`} placeholder="e.g. Trip to Spain" maxLength={80} />
        </label>
        <label>
          <span className="text-sm font-medium text-slate-700">From</span>
          <input type="date" name="startDate" className={`${input} mt-1`} defaultValue={`${season}-07-06`} required />
        </label>
        <label>
          <span className="text-sm font-medium text-slate-700">To</span>
          <input type="date" name="endDate" className={`${input} mt-1`} defaultValue={`${season}-07-17`} required />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" name="partial" checked={partial} onChange={(e) => setPartial(e.target.checked)} className="rounded border-slate-300" /> Only part of the day
      </label>
      {partial && (
        <div className="grid max-w-sm grid-cols-2 gap-3">
          <label>
            <span className="text-sm font-medium text-slate-700">From</span>
            <input type="time" name="startTime" className={`${input} mt-1`} defaultValue="12:00" />
          </label>
          <label>
            <span className="text-sm font-medium text-slate-700">Until</span>
            <input type="time" name="endTime" className={`${input} mt-1`} defaultValue="16:00" />
          </label>
        </div>
      )}
      <div className="flex items-center gap-3">
        <button className={btn.primary} disabled={pending}>Add</button>
        <Result state={state} />
      </div>
    </form>
  );
}

export function ManualActivityForm({ childId, season }: { childId: number; season: number }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addManualActivity, null);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="childId" value={childId} />
      <label className="sm:col-span-2">
        <span className="text-sm font-medium text-slate-700">Activity</span>
        <input name="title" className={`${input} mt-1`} placeholder="e.g. Swimming lessons at the local pool" required maxLength={120} />
      </label>
      <label>
        <span className="text-sm font-medium text-slate-700">Provider <span className="font-normal text-slate-400">(optional)</span></span>
        <input name="provider" className={`${input} mt-1`} />
      </label>
      <label>
        <span className="text-sm font-medium text-slate-700">Price, kr. <span className="font-normal text-slate-400">(optional)</span></span>
        <input name="price" inputMode="numeric" className={`${input} mt-1`} />
      </label>
      <label>
        <span className="text-sm font-medium text-slate-700">From</span>
        <input type="date" name="startDate" className={`${input} mt-1`} defaultValue={`${season}-06-15`} required />
      </label>
      <label>
        <span className="text-sm font-medium text-slate-700">To</span>
        <input type="date" name="endDate" className={`${input} mt-1`} defaultValue={`${season}-06-19`} required />
      </label>
      <label>
        <span className="text-sm font-medium text-slate-700">Starts</span>
        <input type="time" name="startTime" className={`${input} mt-1`} defaultValue="09:00" required />
      </label>
      <label>
        <span className="text-sm font-medium text-slate-700">Ends</span>
        <input type="time" name="endTime" className={`${input} mt-1`} defaultValue="12:00" required />
      </label>
      <fieldset className="sm:col-span-2">
        <legend className="text-sm font-medium text-slate-700">Days <span className="font-normal text-slate-400">(none selected = Mon–Fri)</span></legend>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => (
            <label key={d} className="cursor-pointer rounded-full px-3 py-1 text-sm ring-1 ring-slate-300 has-[:checked]:bg-slate-900 has-[:checked]:text-white">
              <input type="checkbox" name="weekdays" value={i + 1} className="sr-only" />
              {d}
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        <span className="text-sm font-medium text-slate-700">Status</span>
        <select name="status" className={`${input} mt-1`}>
          <option value="registered">Registered (locked)</option>
          <option value="planned">Just planned</option>
        </select>
      </label>
      <div className="flex items-end gap-3">
        <button className={btn.primary} disabled={pending}>Add activity</button>
      </div>
      <div className="sm:col-span-2"><Result state={state} /></div>
    </form>
  );
}
