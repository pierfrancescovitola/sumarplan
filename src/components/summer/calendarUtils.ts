/** Client-side helpers for the summer calendar (ISO date strings, Iceland = UTC). */
import { CalendarHeart, Clock, Moon, Plane, ShieldCheck, Users, type LucideIcon } from "lucide-react";
import type { CalBlock, CalItem, ChildCalendar } from "@/lib/planner/family";
import { groupIsk } from "@/lib/format";

export const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
export const weekday = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay() || 7;
export const fmtDay = (d: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });
export const fmtRange = (a: string, b: string) =>
  a === b ? fmtDay(a, { weekday: "short", day: "numeric", month: "short" }) : a.slice(0, 7) === b.slice(0, 7) ? `${Number(a.slice(8))}–${fmtDay(b)}` : `${fmtDay(a)} – ${fmtDay(b)}`;
export const isoWeekNo = (d: string) => {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + 4 - (x.getUTCDay() || 7));
  const y = new Date(Date.UTC(x.getUTCFullYear(), 0, 1));
  return Math.ceil(((x.getTime() - y.getTime()) / 86400000 + 1) / 7);
};
/** ISK with Icelandic digit grouping, e.g. 21.900 kr. */
export const isk = (n: number | null) => (n == null ? "Price not published" : n === 0 ? "Free" : `${groupIsk(n)} kr.`);
export const WD = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const dayRun = (from: number, to: number) => (from === to ? WD[from + 1] : `${WD[from + 1]}–${WD[to + 1]}`);

export const HOLIDAY_NAME = (d: string) => (d.slice(5) === "06-17" ? "National Day" : d.slice(5, 7) === "08" ? "Commerce Day" : "Whit Monday");

/** Visual language for time away and other commitments, by block kind. */
export const BLOCK_STYLE: Record<string, { label: string; icon: LucideIcon; cls: string }> = {
  vacation: { label: "Trip", icon: Plane, cls: "hatched bg-amber-50 text-amber-900 ring-amber-200" },
  travel: { label: "Trip", icon: Plane, cls: "hatched bg-amber-50 text-amber-900 ring-amber-200" },
  grandparents: { label: "With family", icon: Users, cls: "bg-violet-50 text-violet-900 ring-violet-200" },
  childcare_arranged: { label: "Childcare arranged", icon: ShieldCheck, cls: "bg-emerald-50 text-emerald-900 ring-emerald-200" },
  no_activities: { label: "No activities needed", icon: Moon, cls: "hatched bg-slate-100 text-slate-600 ring-slate-200" },
  personal: { label: "Other plans", icon: CalendarHeart, cls: "bg-slate-100 text-slate-700 ring-slate-200" },
};
export const blockStyle = (kind: string) => BLOCK_STYLE[kind] ?? { label: "Other plans", icon: Clock, cls: BLOCK_STYLE.personal.cls };

export type Run = { from: number; to: number };
export type LaneModel = {
  days: string[];
  items: (Run & { item: CalItem })[];
  blocks: (Run & { block: CalBlock })[];
  open: Run[];
  partial: Run[];
  holidays: number[];
  inWindow: boolean[];
  milestones: { idx: number; kind: "last" | "first" }[];
};

function runs(flags: boolean[], skip: (i: number) => boolean): Run[] {
  const out: Run[] = [];
  for (let i = 0; i < 5; i++) {
    if (!flags[i]) continue;
    let j = i;
    while (j + 1 < 5 && (flags[j + 1] || skip(j + 1))) j++;
    while (j > i && !flags[j]) j--;
    out.push({ from: i, to: j });
    i = j;
  }
  return out;
}

/** What one child has in one week (Mon–Fri), as day-index runs. */
export function laneModel(kid: ChildCalendar, week: string, holidaySet: Set<string>, confirmedOnly: boolean): LaneModel {
  const days = [0, 1, 2, 3, 4].map((i) => addDays(week, i));
  const inWindow = days.map((d) => d >= kid.summerStart && d <= kid.summerEnd);
  const holidays = days.map((d, i) => (holidaySet.has(d) && inWindow[i] ? i : -1)).filter((i) => i >= 0);
  const items: LaneModel["items"] = [];
  const itemDay = new Set<number>();
  for (const it of kid.items) {
    if (confirmedOnly && it.status !== "registered") continue;
    const wd = it.weekdays?.length ? it.weekdays : [1, 2, 3, 4, 5];
    const idx = days.map((d, i) => (d >= it.startDate && d <= it.endDate && wd.includes(weekday(d)) && !holidaySet.has(d) ? i : -1)).filter((i) => i >= 0);
    if (!idx.length) continue;
    idx.forEach((i) => itemDay.add(i));
    items.push({ item: it, from: idx[0], to: idx[idx.length - 1] });
  }
  const blocks: LaneModel["blocks"] = [];
  const blocked = new Set<number>();
  for (const b of kid.blocks) {
    const idx = days.map((d, i) => (d >= b.startDate && d <= b.endDate && inWindow[i] ? i : -1)).filter((i) => i >= 0);
    if (!idx.length) continue;
    if (b.allDay) idx.forEach((i) => blocked.add(i));
    blocks.push({ block: b, from: idx[0], to: idx[idx.length - 1] });
  }
  const openSet = new Set(kid.openDays);
  const gap = new Set(days.map((d, i) => (openSet.has(d) ? i : -1)).filter((i) => i >= 0));
  const partialSet = new Set(kid.partialDays);
  const skip = (i: number) => holidays.includes(i);
  const open = confirmedOnly ? [] : runs([0, 1, 2, 3, 4].map((i) => gap.has(i) && !itemDay.has(i) && !blocked.has(i)), skip);
  const partial = confirmedOnly ? [] : runs([0, 1, 2, 3, 4].map((i) => partialSet.has(days[i]) && itemDay.has(i) && !blocked.has(i)), skip);
  const milestones: LaneModel["milestones"] = [];
  days.forEach((d, i) => {
    if (d === kid.lastSchoolDay) milestones.push({ idx: i, kind: "last" });
    if (d === kid.firstSchoolDay) milestones.push({ idx: i, kind: "first" });
  });
  items.sort((a, b) => a.from - b.from || a.item.startTime.localeCompare(b.item.startTime));
  return { days, items, blocks, open, partial, holidays, inWindow, milestones };
}
