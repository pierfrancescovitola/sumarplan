"use client";
import Form from "next/form";
import Link from "next/link";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { GROUPS, GROUP_KEYS, type GroupKey } from "@/lib/domain/groups";
import { GroupIcon } from "@/components/ui";

type Values = { q?: string; group?: string; age?: string; area?: string; week?: string };

function href(v: Values, patch: Partial<Values>) {
  const p = new URLSearchParams();
  for (const [k, val] of Object.entries({ ...v, ...patch })) if (val) p.set(k, val);
  const s = p.toString();
  return `/courses${s ? `?${s}` : ""}`;
}

const sel =
  "rounded-full border-0 bg-white py-2 pl-3.5 pr-8 text-sm font-medium text-slate-800 ring-1 ring-inset ring-slate-300 hover:ring-slate-400 focus:ring-2 focus:ring-fjord-600";

export function ExploreFilters({ values, areas, weeks, season }: { values: Values; areas: string[]; weeks: { value: string; label: string }[]; season: number }) {
  const submit = (e: React.ChangeEvent<HTMLSelectElement>) => e.currentTarget.form?.requestSubmit();
  const active = !!(values.q || values.group || values.age || values.area || values.week);
  return (
    <div className="space-y-4">
      <Form action="/courses" className="space-y-4">
        {values.group && <input type="hidden" name="group" value={values.group} />}
        <div className="relative max-w-2xl">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            name="q"
            defaultValue={values.q ?? ""}
            placeholder="Search activities or providers"
            aria-label="Search activities or providers"
            className="block w-full rounded-full border-0 bg-white py-3.5 pl-12 pr-28 text-base text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-fjord-600"
          />
          <button className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full bg-fjord-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-fjord-800">Search</button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-slate-400" aria-hidden />
          <select name="age" defaultValue={values.age ?? ""} onChange={submit} className={sel} aria-label={`Child's age in ${season}`}>
            <option value="">Any age</option>
            {Array.from({ length: 14 }, (_, i) => i + 3).map((a) => (
              <option key={a} value={a}>Age {a}</option>
            ))}
          </select>
          <select name="area" defaultValue={values.area ?? ""} onChange={submit} className={sel} aria-label="Area">
            <option value="">Anywhere</option>
            {areas.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <select name="week" defaultValue={values.week ?? ""} onChange={submit} className={sel} aria-label="Week">
            <option value="">Any week</option>
            {weeks.map((w) => (
              <option key={w.value} value={w.value}>{w.label}</option>
            ))}
          </select>
          {active && (
            <Link href="/courses" className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">
              <X className="h-4 w-4" aria-hidden /> Clear all
            </Link>
          )}
        </div>
      </Form>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <Chip href={href(values, { group: undefined })} active={!values.group}>All</Chip>
        {GROUP_KEYS.map((g: GroupKey) => (
          <Chip key={g} href={href(values, { group: g })} active={values.group === g}>
            <GroupIcon group={g} className="h-4 w-4" />
            {GROUPS[g].label}
          </Chip>
        ))}
      </div>
    </div>
  );
}

function Chip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? "true" : undefined}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium ring-1 ring-inset transition ${
        active ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-700 ring-slate-200 hover:ring-slate-400"
      }`}
    >
      {children}
    </Link>
  );
}
