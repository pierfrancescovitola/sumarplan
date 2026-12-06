"use client";
/**
 * Horizontal overview of one child's summer: one cell per week, coloured by how well it is covered.
 * Clicking a week opens the "activities that fit this week" panel.
 */
import type { ChildCalendar } from "@/lib/planner/family";
import { fmtDay, isoWeekNo, laneModel } from "./calendarUtils";
import type { Drawer } from "./panels";

type WeekState = "out" | "open" | "mixed" | "partial" | "away" | "covered";

const STATE: Record<WeekState, { cls: string; label: string }> = {
  covered: { cls: "bg-fjord-600 text-white", label: "Covered" },
  partial: { cls: "bg-fjord-200 text-fjord-900", label: "Part of the day open" },
  mixed: { cls: "border border-dashed border-fjord-400 bg-fjord-50 text-fjord-800", label: "Some days open" },
  open: { cls: "border border-dashed border-slate-400 bg-white text-slate-600", label: "Open" },
  away: { cls: "hatched bg-amber-50 text-amber-900 ring-1 ring-inset ring-amber-200", label: "Time away" },
  out: { cls: "bg-slate-100 text-slate-400", label: "School" },
};

function weekState(kid: ChildCalendar, week: string, holidays: Set<string>): WeekState {
  const m = laneModel(kid, week, holidays, false);
  const working = m.inWindow.filter((ok, i) => ok && !m.holidays.includes(i)).length;
  if (!working) return "out";
  const openDays = m.open.reduce((s, r) => s + r.to - r.from + 1, 0);
  if (openDays >= working) return m.blocks.length ? "away" : "open";
  if (openDays > 0) return "mixed";
  if (m.partial.length) return "partial";
  if (m.blocks.length && !m.items.length) return "away";
  return "covered";
}

export function SeasonStrip({ kid, weeks, holidays, onOpen, compact }: { kid: ChildCalendar; weeks: string[]; holidays: Set<string>; onOpen: (d: Drawer) => void; compact?: boolean }) {
  const states = weeks.map((w) => ({ week: w, state: weekState(kid, w, holidays) }));
  const summer = states.filter((s) => s.state !== "out");
  const done = summer.filter((s) => s.state === "covered" || s.state === "away").length;
  return (
    <div className={compact ? "" : "rounded-3xl bg-white p-4 ring-1 ring-slate-200 sm:p-5"}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-semibold text-slate-900">
          {kid.nickname}
          <span className="ml-2 font-normal text-slate-500">
            {done} of {summer.length} summer weeks sorted
          </span>
        </p>
        {!compact && (
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
            {(["covered", "partial", "mixed", "open", "away"] as const).map((s) => (
              <span key={s} className="flex items-center gap-1">
                <span className={`h-3 w-4 rounded ${STATE[s].cls}`} /> {STATE[s].label}
              </span>
            ))}
          </div>
        )}
      </div>
      <ol className="no-scrollbar flex gap-1 overflow-x-auto pb-1">
        {states.map(({ week, state }) => (
          <li key={week} className="min-w-11 flex-1">
            <button
              type="button"
              disabled={state === "out" || state === "away"}
              onClick={() => onOpen({ type: "week", kid, week })}
              aria-label={`Week ${isoWeekNo(week)} · ${fmtDay(week)} · ${STATE[state].label}`}
              className={`flex h-10 w-full items-center justify-center rounded-lg text-[11px] font-semibold tabular-nums transition enabled:hover:brightness-95 enabled:hover:ring-2 enabled:hover:ring-fjord-400 ${STATE[state].cls}`}
            >
              {isoWeekNo(week)}
            </button>
            {!compact && <p className="mt-1 truncate text-center text-[10px] text-slate-400">{fmtDay(week)}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}
