/**
 * Verified compulsory-school (grunnskóli) calendar dates per municipality, with sources.
 *
 * Only dates that a municipality or its schools have published are listed. Individual schools can
 * differ, so the UI always lets parents change the dates. Where nothing has been verified, the
 * planner falls back to a typical window and says so.
 * Checked 2026-11-30.
 */
import { addDays, isoWeekday, type ISODate } from "./dates";

export type SchoolCalendar = {
  municipality: string;
  /** Summer the dates belong to */
  season: number;
  lastSchoolDay: ISODate | null;
  firstSchoolDay: ISODate | null;
  /** Known exceptions, shown next to the dates */
  note?: string;
  sources: { url: string; quote: string }[];
};

export const SCHOOL_CALENDARS: SchoolCalendar[] = [
  {
    municipality: "Reykjavík",
    season: 2026,
    lastSchoolDay: "2026-06-10",
    firstSchoolDay: "2026-08-24",
    note: "A few schools differ – Fellaskóli’s last day was 9 June.",
    sources: [
      {
        url: "https://fundur.reykjavik.is/sites/default/files/agenda-items/274_7.1%20Minnisblad_Sk%C3%B3ladagatal%202025_2026.pdf",
        quote: "Skólaslit í öllum grunnskólum borgarinnar verði miðvikudaginn 10. júní 2026.",
      },
      {
        url: "https://fundur.reykjavik.is/sites/default/files/agenda-items/293_8.1%20Sk%C3%B3ladagatal%202025-2026.pdf",
        quote: "Fellaskóli óskar eftir tvöföldum degi þegar vorhátíð er haldin síðdegis þann 2. júní 2026. Í staðinn eru skólaslitin degi fyrr eða þann 9. júní 2026.",
      },
      {
        // The memo names the weekday as "föstudaginn", but 24 August 2026 is a Monday; school calendars confirm Monday 24 August.
        url: "https://fundur.reykjavik.is/sites/default/files/agenda-items/293_7.1%20Minnisbla%C3%B0_sk%C3%B3ladagatal%202026%20-%202027.pdf",
        quote: "Gert er ráð fyrir að skólasetning verði í öllum grunnskólum Reykjavíkur föstudaginn 24. ágúst 2026.",
      },
      { url: "https://hagaskoli.reykjavik.is/frettir/2026/skoladagatal-2026-2027", quote: "mánudaginn 24. ágúst" },
    ],
  },
  {
    municipality: "Reykjavík",
    season: 2027,
    lastSchoolDay: "2027-06-10",
    firstSchoolDay: null, // the 2027–2028 calendar has not been published yet
    sources: [
      {
        url: "https://fundur.reykjavik.is/sites/default/files/agenda-items/293_7.1%20Minnisbla%C3%B0_sk%C3%B3ladagatal%202026%20-%202027.pdf",
        quote: "Skólaslit í öllum grunnskólum borgarinnar verði fimmtudaginn 10. júní 2027.",
      },
    ],
  },
];

export function schoolCalendarFor(municipality: string | null | undefined, season: number): SchoolCalendar | null {
  if (!municipality) return null;
  return SCHOOL_CALENDARS.find((c) => c.municipality === municipality && c.season === season) ?? null;
}

/** Summer holiday implied by the school calendar: the day after the last school day until the day before school starts. */
export function holidayFromCalendar(cal: SchoolCalendar, fallback: { summerStart: ISODate; summerEnd: ISODate }): { summerStart: ISODate; summerEnd: ISODate } {
  return {
    summerStart: cal.lastSchoolDay ? addDays(cal.lastSchoolDay, 1) : fallback.summerStart,
    summerEnd: cal.firstSchoolDay ? addDays(cal.firstSchoolDay, -1) : fallback.summerEnd,
  };
}

/** The school days around a holiday window: last weekday before it starts, first weekday after it ends. */
export function schoolMilestones(summerStart: ISODate, summerEnd: ISODate): { lastSchoolDay: ISODate; firstSchoolDay: ISODate } {
  let last = addDays(summerStart, -1);
  while (isoWeekday(last) > 5) last = addDays(last, -1);
  let first = addDays(summerEnd, 1);
  while (isoWeekday(first) > 5) first = addDays(first, 1);
  return { lastSchoolDay: last, firstSchoolDay: first };
}

/** Holiday window from the school days parents think in: the day after the last school day to the day before school starts. */
export function holidayFromSchoolDays(lastSchoolDay: ISODate, firstSchoolDay: ISODate): { summerStart: ISODate; summerEnd: ISODate } {
  return { summerStart: addDays(lastSchoolDay, 1), summerEnd: addDays(firstSchoolDay, -1) };
}
