import type { SessionCandidate, OptimizerInput, FixedItem, Block } from "@/lib/optimizer/types";
import { PreferencesSchema, type Preferences } from "@/lib/domain/preferences";

let nextId = 1000;

export function candidate(over: Partial<SessionCandidate> = {}): SessionCandidate {
  const id = over.sessionId ?? nextId++;
  return {
    sessionId: id,
    courseId: id,
    courseName: `Course ${id}`,
    providerName: "Test provider",
    category: "football",
    dataStatus: "verified",
    stale: false,
    cancelled: false,
    availability: "open",
    startDate: "2027-06-14",
    endDate: "2027-06-18",
    weekdays: null,
    startTime: "09:00",
    endTime: "16:00",
    priceIsk: 20000,
    location: { lat: 64.1466, lng: -21.9426, label: "Test venue" },
    eligibility: { ageMin: 6, ageMax: 12, birthYearMin: null, birthYearMax: null, gradeMin: null, gradeMax: null },
    registrationOpensAt: null,
    ...over,
  };
}

export function prefs(over: Partial<Preferences> = {}): Preferences {
  return PreferencesSchema.parse({
    summerStart: "2027-06-14",
    summerEnd: "2027-06-25",
    careStart: "09:00",
    careEnd: "16:00",
    maxTravelMinutes: null,
    ...over,
  });
}

export function input(over: Partial<OptimizerInput> = {}): OptimizerInput {
  return {
    season: 2027,
    child: { birthYear: 2018, grade: null, home: { lat: 64.1466, lng: -21.9426 } },
    preferences: prefs(),
    candidates: [],
    fixed: [],
    blocks: [],
    notInterested: [],
    ...over,
  };
}

export function fixed(over: Partial<FixedItem> = {}): FixedItem {
  return {
    key: "session:1",
    kind: "session",
    sessionId: 1,
    title: "Registered course",
    category: "swimming",
    startDate: "2027-06-14",
    endDate: "2027-06-18",
    weekdays: null,
    startTime: "09:00",
    endTime: "12:00",
    priceIsk: 10000,
    location: { lat: 64.1466, lng: -21.9426, label: "Pool" },
    locked: true,
    personalStatus: "registered",
    ...over,
  };
}

export function block(over: Partial<Block> = {}): Block {
  return {
    id: 1,
    title: "Family vacation",
    kind: "vacation",
    startDate: "2027-06-21",
    endDate: "2027-06-25",
    allDay: true,
    startTime: null,
    endTime: null,
    countsAsCovered: false,
    ...over,
  };
}

/** Every pair of placed items must not overlap in time on any shared day. */
export function assertNoOverlaps(items: { startDate: string; endDate: string; startTime: string; endTime: string; title: string }[]) {
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j];
      const datesOverlap = a.startDate <= b.endDate && b.startDate <= a.endDate;
      const timesOverlap = a.startTime < b.endTime && b.startTime < a.endTime;
      if (datesOverlap && timesOverlap) throw new Error(`Overlap: ${a.title} / ${b.title}`);
    }
}
