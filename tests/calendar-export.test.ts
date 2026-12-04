import { describe, it, expect } from "vitest";
import { buildIcs, googleCalendarUrl } from "@/lib/calendarExport";

const ev = { uid: "s1", title: "Sumarnámskeið Víkings", childName: "Sóla", startDate: "2026-06-15", endDate: "2026-06-19", startTime: "09:00", endTime: "16:00", weekdays: null, location: "Víkin, Reykjavík", url: "https://vikingur.is/sumarnamskeid/" };

describe("calendar export", () => {
  it("writes one weekly event on the meeting days and skips 17 June", () => {
    const ics = buildIcs([ev], "Summer 2026", new Date("2026-11-30T12:00:00Z"));
    const unfolded = ics.replace(/\r\n /g, "");
    expect(unfolded).toContain("BEGIN:VCALENDAR");
    expect(unfolded).toContain("DTSTART:20260615T090000Z");
    expect(unfolded).toContain("DTEND:20260615T160000Z");
    expect(unfolded).toContain("RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;UNTIL=20260619T235900Z");
    expect(unfolded).toContain("EXDATE:20260617T090000Z"); // Icelandic National Day
    expect(unfolded).toContain("SUMMARY:Sumarnámskeið Víkings (Sóla)");
    expect(unfolded).toContain("LOCATION:Víkin\\, Reykjavík");
    expect(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });

  it("builds a Google Calendar link with the same recurrence", () => {
    const u = new URL(googleCalendarUrl(ev));
    expect(u.hostname).toBe("calendar.google.com");
    expect(u.searchParams.get("dates")).toBe("20260615T090000Z/20260615T160000Z");
    expect(u.searchParams.get("recur")).toBe("RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;UNTIL=20260619");
  });
});
