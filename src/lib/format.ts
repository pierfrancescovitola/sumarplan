/**
 * Locale-aware formatting. UI language is English for now (LOC-1) but numbers and currency follow
 * Icelandic conventions; swapping UI_LOCALE to "is-IS" is the only change needed here. LOC-4
 */
export const UI_LOCALE = "en-GB";
const TZ = "Atlantic/Reykjavik";

/**
 * Icelandic number grouping ("21.900"), done by hand: browsers without Icelandic locale data
 * would otherwise print "21,900" and disagree with the server.
 */
export function groupIsk(n: number): string {
  const s = String(Math.round(Math.abs(n)));
  return (n < 0 ? "-" : "") + s.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function isk(n: number | null | undefined): string {
  if (n == null) return "Not published";
  if (n === 0) return "Free";
  return `${groupIsk(n)} kr.`;
}

export function date(d: string | Date | null | undefined, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }): string {
  if (!d) return "—";
  const x = typeof d === "string" ? new Date(d.length === 10 ? `${d}T12:00:00Z` : d) : d;
  return x.toLocaleDateString(UI_LOCALE, { timeZone: TZ, ...opts });
}

export function dateRange(a: string | null, b: string | null): string {
  if (!a || !b) return "Dates not published";
  if (a === b) return date(a, { weekday: "short", day: "numeric", month: "short" });
  const sameMonth = a.slice(0, 7) === b.slice(0, 7);
  return sameMonth ? `${Number(a.slice(8))}–${date(b)}` : `${date(a)} – ${date(b)}`;
}

export function dateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const x = typeof d === "string" ? new Date(d) : d;
  return x.toLocaleString(UI_LOCALE, { timeZone: TZ, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function ago(d: Date | null | undefined, now = new Date()): string {
  if (!d) return "never";
  const s = Math.round((now.getTime() - d.getTime()) / 1000);
  if (s < 0) return `in ${ago(now, d).replace(" ago", "")}`;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

export function minutes(n: number): string {
  const h = Math.floor(n / 60);
  const m = n % 60;
  return h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
}

/** Mondays of the summer weeks (June–August) of a season, for week pickers. */
export function summerWeeks(season: number): { value: string; label: string }[] {
  const out: { value: string; label: string }[] = [];
  const first = new Date(`${season}-06-01T12:00:00Z`);
  const shift = (8 - (first.getUTCDay() || 7)) % 7; // days to the first Monday on/after 1 June
  for (let d = new Date(first.getTime() + shift * 86400000); d.getUTCMonth() <= 7; d = new Date(d.getTime() + 7 * 86400000)) {
    const mon = d.toISOString().slice(0, 10);
    const fri = new Date(d.getTime() + 4 * 86400000).toISOString().slice(0, 10);
    out.push({ value: mon, label: `Week of ${dateRange(mon, fri)}` });
  }
  return out;
}
