/**
 * Export confirmed activities to other calendars.
 *  - buildIcs: an iCalendar file (RFC 5545) for Apple Calendar, Outlook and Google Calendar import.
 *  - googleCalendarUrl: "add this event" link for Google Calendar.
 * A multi-day session is one weekly-recurring event on its meeting days (Mon–Fri by default),
 * with Icelandic public holidays excluded – the same days the Sumarplan calendar shows.
 */
import { eachDay, icelandicSummerHolidays, isoWeekday } from "@/lib/domain/dates";

export type ExportEvent = {
  uid: string;
  title: string;
  childName?: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;
  startTime: string; // HH:MM, Iceland time (UTC+0 all year)
  endTime: string;
  weekdays: number[] | null; // 1 = Mon … 7 = Sun; null = Mon–Fri
  location?: string | null;
  url?: string | null;
  note?: string | null;
};

const BYDAY = ["", "MO", "TU", "WE", "TH", "FR", "SA", "SU"];

function days(e: ExportEvent): string[] {
  const holidays = new Set(icelandicSummerHolidays(Number(e.startDate.slice(0, 4))));
  const wd = e.weekdays?.length ? e.weekdays : [1, 2, 3, 4, 5];
  return eachDay(e.startDate, e.endDate).filter((d) => wd.includes(isoWeekday(d)) && !holidays.has(d));
}

const stamp = (d: string, t: string) => `${d.replaceAll("-", "")}T${t.replace(":", "")}00`;

/** Escape text values per RFC 5545 §3.3.11 and fold long lines at 75 octets. */
function esc(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}
function fold(line: string): string {
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > 74) {
      out.push(cur);
      cur = " " + ch;
    } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n");
}

export function buildIcs(events: ExportEvent[], calendarName: string, now = new Date()): string {
  const dtstamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Sumarplan//Summer calendar//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${esc(calendarName)}`, "X-WR-TIMEZONE:Atlantic/Reykjavik"];
  for (const e of events) {
    const ds = days(e);
    if (!ds.length) continue;
    const first = ds[0];
    const last = ds[ds.length - 1];
    const all = eachDay(first, last).filter((d) => (e.weekdays?.length ? e.weekdays : [1, 2, 3, 4, 5]).includes(isoWeekday(d)));
    const skipped = all.filter((d) => !ds.includes(d)); // public holidays
    const wd = [...new Set(all.map(isoWeekday))].sort();
    const summary = e.childName ? `${e.title} (${e.childName})` : e.title;
    const desc = [e.note, e.url].filter(Boolean).join("\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.uid}@sumarplan`,
      `DTSTAMP:${dtstamp}`,
      // Iceland is UTC+0 with no daylight saving, so times are written as UTC.
      `DTSTART:${stamp(first, e.startTime)}Z`,
      `DTEND:${stamp(first, e.endTime)}Z`,
      ...(ds.length > 1 ? [`RRULE:FREQ=WEEKLY;BYDAY=${wd.map((d) => BYDAY[d]).join(",")};UNTIL=${stamp(last, "23:59")}Z`] : []),
      ...(skipped.length ? [`EXDATE:${skipped.map((d) => `${stamp(d, e.startTime)}Z`).join(",")}`] : []),
      `SUMMARY:${esc(summary)}`,
      ...(e.location ? [`LOCATION:${esc(e.location)}`] : []),
      ...(desc ? [`DESCRIPTION:${esc(desc)}`] : []),
      ...(e.url ? [`URL:${e.url}`] : []),
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

export function googleCalendarUrl(e: ExportEvent): string {
  const ds = days(e);
  const first = ds[0] ?? e.startDate;
  const last = ds[ds.length - 1] ?? e.endDate;
  const wd = [...new Set((e.weekdays?.length ? e.weekdays : [1, 2, 3, 4, 5]))].sort();
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: e.childName ? `${e.title} (${e.childName})` : e.title,
    dates: `${stamp(first, e.startTime)}Z/${stamp(first, e.endTime)}Z`,
    ctz: "Atlantic/Reykjavik",
  });
  if (ds.length > 1) p.set("recur", `RRULE:FREQ=WEEKLY;BYDAY=${wd.map((d) => BYDAY[d]).join(",")};UNTIL=${last.replaceAll("-", "")}`);
  if (e.location) p.set("location", e.location);
  const details = [e.note, e.url].filter(Boolean).join("\n");
  if (details) p.set("details", details);
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}
