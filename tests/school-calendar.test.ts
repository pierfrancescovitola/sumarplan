import { describe, it, expect } from "vitest";
import { holidayFromSchoolDays, schoolCalendarFor, schoolMilestones } from "@/lib/domain/schoolCalendars";
import { isoWeekday } from "@/lib/domain/dates";

describe("school calendars", () => {
  it("uses Reykjavík's published 2026 dates, with a source quote for each", () => {
    const c = schoolCalendarFor("Reykjavík", 2026)!;
    expect(c).toMatchObject({ lastSchoolDay: "2026-06-10", firstSchoolDay: "2026-08-24" });
    expect(c.sources.some((s) => s.quote.includes("10. júní 2026"))).toBe(true);
    expect(isoWeekday(c.firstSchoolDay!)).toBe(1); // Monday – the memo's "föstudaginn" is a typo
    expect(schoolCalendarFor("Kópavogur", 2026)).toBeNull(); // not verified → no preset
  });
  it("converts between school days and the holiday window", () => {
    const h = holidayFromSchoolDays("2026-06-10", "2026-08-24");
    expect(h).toEqual({ summerStart: "2026-06-11", summerEnd: "2026-08-23" });
    expect(schoolMilestones(h.summerStart, h.summerEnd)).toEqual({ lastSchoolDay: "2026-06-10", firstSchoolDay: "2026-08-24" });
    expect(schoolMilestones("2026-06-08", "2026-08-21")).toEqual({ lastSchoolDay: "2026-06-05", firstSchoolDay: "2026-08-24" });
  });
});
