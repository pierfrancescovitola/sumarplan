/**
 * Calendar helpers. All dates are local Iceland dates ("YYYY-MM-DD"); Iceland is UTC+0 all year
 * with no DST, so UTC date arithmetic is exact. Times are "HH:MM".
 */

export type ISODate = string;

export function parseDate(d: ISODate): Date {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}

export function fmtDate(d: Date): ISODate {
  return d.toISOString().slice(0, 10);
}

export function addDays(d: ISODate, n: number): ISODate {
  const x = parseDate(d);
  x.setUTCDate(x.getUTCDate() + n);
  return fmtDate(x);
}

/** ISO weekday 1=Mon … 7=Sun */
export function isoWeekday(d: ISODate): number {
  const w = parseDate(d).getUTCDay();
  return w === 0 ? 7 : w;
}

export function eachDay(start: ISODate, end: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

export function mondayOf(d: ISODate): ISODate {
  return addDays(d, 1 - isoWeekday(d));
}

export function toMinutes(t: string): number {
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(t.trim());
  if (!m) throw new Error(`Invalid time "${t}"`);
  return Number(m[1]) * 60 + Number(m[2]);
}

export function fromMinutes(n: number): string {
  return `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
}

export function isValidTime(t: string | null | undefined): t is string {
  if (!t) return false;
  const m = /^(\d{1,2}):(\d{2})$/.exec(t);
  return !!m && Number(m[1]) < 24 && Number(m[2]) < 60;
}

export function isValidDate(d: string | null | undefined): d is string {
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  return fmtDate(parseDate(d)) === d;
}

/** Icelandic public holidays that fall in a typical summer holiday (school is out). */
export function icelandicSummerHolidays(year: number): ISODate[] {
  const out: ISODate[] = [`${year}-06-17`]; // Þjóðhátíðardagurinn
  // Frídagur verslunarmanna: first Monday in August
  let d = `${year}-08-01`;
  while (isoWeekday(d) !== 1) d = addDays(d, 1);
  out.push(d);
  // Whit Monday (annar í hvítasunnu) can fall in early June: Easter + 50 days
  const easter = easterSunday(year);
  const whitMonday = addDays(easter, 50);
  if (whitMonday >= `${year}-06-01`) out.push(whitMonday);
  return out.sort();
}

/** Anonymous Gregorian algorithm */
function easterSunday(y: number): ISODate {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Typical Reykjavík-area school summer holiday, used only as a form default. */
export function defaultSummerWindow(season: number): { start: ISODate; end: ISODate } {
  return { start: `${season}-06-09`, end: `${season}-08-21` };
}

/** English names for the summer public holidays (Icelandic names in brackets are proper names). */
export function summerHolidayName(d: ISODate): string {
  if (d.slice(5) === "06-17") return "National Day";
  if (d.slice(5, 7) === "08") return "Commerce Day";
  return "Whit Monday";
}
