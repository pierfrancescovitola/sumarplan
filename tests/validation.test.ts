import { describe, it, expect } from "vitest";
import { validateExtractedCourse, dedupeKey, findProbableDuplicates, compareSessions, deriveDataStatus } from "@/lib/validation/checks";
import { emptySession, type ExtractedCourse } from "@/lib/validation/schema";
import { checkEligibility } from "@/lib/domain/eligibility";
import { interpretWithRules } from "@/lib/ai/interpret";

function course(over: Partial<ExtractedCourse> = {}): ExtractedCourse {
  return {
    externalKey: "k",
    name: "Sumarnámskeið",
    nameEn: null,
    providerName: "Félagið",
    providerWebsite: null,
    description: null,
    category: "day_camp",
    municipality: null,
    venue: null,
    address: null,
    lat: null,
    lng: null,
    ageMin: null,
    ageMax: null,
    birthYearMin: null,
    birthYearMax: null,
    gradeMin: null,
    gradeMax: null,
    eligibilityText: null,
    registrationUrl: null,
    registrationUrlKind: null,
    sourceUrl: "https://example.is/a",
    season: 2027,
    cancelled: false,
    sessions: [],
    evidence: {},
    method: "structured",
    ...over,
  };
}

const NOW = new Date("2026-11-24T12:00:00Z");

describe("validation – schema & consistency (ACC-3, ACC-5)", () => {
  it("rejects end date before start date and end time before start time", () => {
    const s = { ...emptySession("1"), startDate: "2027-06-18", endDate: "2027-06-14", startTime: "12:00", endTime: "09:00" };
    const v = validateExtractedCourse(course({ sessions: [s] }), { season: 2027, now: NOW });
    expect(v.ok).toBe(false);
    expect(v.issues.map((i) => i.message)).toEqual(expect.arrayContaining(["End date is before start date.", "End time is not after start time."]));
  });

  it("rejects negative or implausible prices and reversed age ranges", () => {
    expect(validateExtractedCourse(course({ sessions: [{ ...emptySession("1"), priceIsk: -5 }] }), { season: 2027, now: NOW }).ok).toBe(false);
    expect(validateExtractedCourse(course({ sessions: [{ ...emptySession("1"), priceIsk: 900_000 }] }), { season: 2027, now: NOW }).ok).toBe(false);
    expect(validateExtractedCourse(course({ ageMin: 12, ageMax: 6 }), { season: 2027, now: NOW }).ok).toBe(false);
  });

  it("rejects registration deadline before opening", () => {
    const s = { ...emptySession("1"), registrationOpensAt: "2027-04-01T10:00:00+00:00", registrationDeadline: "2027-03-01T10:00:00+00:00" };
    expect(validateExtractedCourse(course({ sessions: [s] }), { season: 2027, now: NOW }).ok).toBe(false);
  });

  it("rejects malformed records", () => {
    expect(validateExtractedCourse({ name: "x" }, { season: 2027 }).ok).toBe(false);
  });
});

describe("validation – evidence (ACC-1, ACC-2)", () => {
  const pageText = "Reiðnámskeið fyrir 8–12 ára. Verð 32.000 kr. Vika 1: 14.–18. júní 2027.";
  it("keeps AI values whose quote appears in the source and drops invented ones", () => {
    const s = { ...emptySession("1"), startDate: "2027-06-14", priceIsk: 32000, availability: "sold_out" as const };
    const c = course({
      method: "ai",
      ageMin: 8,
      ageMax: 12,
      sessions: [s],
      evidence: {
        ageMin: { snippet: "8–12 ára", confidence: 0.9 },
        ageMax: { snippet: "8-12 ára", confidence: 0.9 }, // dash variant still matches after normalisation
        "sessions.0.startDate": { snippet: "14.–18. júní 2027", confidence: 0.9 },
        "sessions.0.priceIsk": { snippet: "Verð 29.000 kr.", confidence: 0.9 }, // not in the page → dropped
        // availability has no evidence → reset to unknown (AV-2)
      },
    });
    const v = validateExtractedCourse(c, { sourceText: pageText, season: 2027, now: NOW });
    expect(v.ok).toBe(true);
    expect(v.course!.ageMin).toBe(8);
    expect(v.course!.ageMax).toBe(12);
    expect(v.course!.sessions[0].startDate).toBe("2027-06-14");
    expect(v.course!.sessions[0].priceIsk).toBeNull();
    expect(v.course!.sessions[0].availability).toBe("unknown");
    expect(v.droppedFields).toEqual(expect.arrayContaining(["sessions.0.priceIsk", "sessions.0.availability"]));
  });
});

describe("duplicates & conflicts (ACC-4, ACC-6)", () => {
  it("builds the same dedupe key regardless of accents, year and case", () => {
    expect(dedupeKey({ providerName: "Knattspyrnufélagið Þróttur", name: "Sumarnámskeið 2027 – Fótbolti", season: 2027 })).toBe(
      dedupeKey({ providerName: "knattspyrnufelagid throttur", name: "Fótbolti sumarnámskeið", season: 2027 }),
    );
  });
  it("finds probable duplicates with overlapping dates", () => {
    const a = { id: 1, providerName: "Valur", name: "Fótboltaskóli Vals", season: 2027, venue: null, sessionDates: [{ startDate: "2027-06-14", endDate: "2027-06-18" }] };
    const b = { id: 2, providerName: "Valur", name: "Fótboltaskóli Vals vika 1", season: 2027, venue: null, sessionDates: [{ startDate: "2027-06-14", endDate: "2027-06-18" }] };
    const c = { id: 3, providerName: "Valur", name: "Handboltaskóli", season: 2027, venue: null, sessionDates: [{ startDate: "2027-06-14", endDate: "2027-06-18" }] };
    expect(findProbableDuplicates(a, [b, c]).map((d) => d.id)).toEqual([2]);
  });
  it("treats unpublished values as no conflict", () => {
    expect(compareSessions({ priceIsk: 10000, startDate: "2027-06-14" }, { priceIsk: null, startDate: "2027-06-14" })).toEqual([]);
    expect(compareSessions({ priceIsk: 10000 }, { priceIsk: 12000 })).toEqual([{ field: "priceIsk", current: 10000, incoming: 12000 }]);
  });
});

describe("data status (ACC-12, ACC-13)", () => {
  const base = { method: "structured" as const, planningSeason: 2027, hasOpenIssues: false, hasSchedulableSession: true, lastVerifiedAt: NOW, now: NOW, staleAfterHours: 72 };
  it("labels previous seasons historical, demo as demo, unknown season unverified", () => {
    expect(deriveDataStatus({ ...base, season: 2026 })).toBe("historical");
    expect(deriveDataStatus({ ...base, season: 2027, method: "demo" })).toBe("demo");
    expect(deriveDataStatus({ ...base, season: null })).toBe("unverified");
    expect(deriveDataStatus({ ...base, season: 2027 })).toBe("verified");
    expect(deriveDataStatus({ ...base, season: 2027, lastVerifiedAt: new Date(NOW.getTime() - 100 * 3600_000) })).toBe("unverified");
    expect(deriveDataStatus({ ...base, season: 2027, hasSchedulableSession: false })).toBe("unverified");
  });
});

describe("eligibility", () => {
  const none = { ageMin: null, ageMax: null, birthYearMin: null, birthYearMax: null, gradeMin: null, gradeMax: null };
  it("handles age, birth year, grade and unknown", () => {
    expect(checkEligibility({ ...none, ageMin: 6, ageMax: 9 }, { birthYear: 2018 }, 2027).status).toBe("eligible"); // turns 9
    expect(checkEligibility({ ...none, ageMin: 6, ageMax: 9 }, { birthYear: 2017 }, 2027).status).toBe("ineligible"); // turns 10
    expect(checkEligibility({ ...none, birthYearMin: 2015, birthYearMax: 2017 }, { birthYear: 2017 }, 2027).status).toBe("eligible");
    expect(checkEligibility({ ...none, gradeMin: 1, gradeMax: 4 }, { birthYear: 2016 }, 2027).status).toBe("ineligible"); // grade 5
    expect(checkEligibility({ ...none, gradeMin: 1, gradeMax: 4 }, { birthYear: 2016, grade: 4 }, 2027).status).toBe("eligible");
    expect(checkEligibility(none, { birthYear: 2018 }, 2027).status).toBe("unknown");
  });
});

describe("rule-based preference interpretation (no AI key)", () => {
  it("extracts interests, avoidances, hours, budget and an away period", () => {
    const r = interpretWithRules("She loves horses and drawing but not football. We're abroad 5-19 July. We need care 8:30-16:00. Budget 150.000 kr.", 2027);
    expect(r.by).toBe("rules");
    expect(r.changes.interests).toEqual(expect.arrayContaining(["horse_riding", "arts"]));
    expect(r.changes.avoid).toEqual(["football"]);
    expect(r.changes.careStart).toBe("08:30");
    expect(r.changes.careEnd).toBe("16:00");
    expect(r.changes.budgetIsk).toBe(150000);
    expect(r.blocks[0]).toMatchObject({ kind: "travel", startDate: "2027-07-05", endDate: "2027-07-19" });
  });
});
