import type { Availability, DataStatus } from "@/lib/domain/status";
import type { EligibilityRule } from "@/lib/domain/eligibility";
import type { Preferences } from "@/lib/domain/preferences";
import type { ISODate } from "@/lib/domain/dates";

export type Geo = { lat: number; lng: number };

/** A course session the optimiser may place. Built from the DB by lib/planner/load.ts */
export type SessionCandidate = {
  sessionId: number;
  courseId: number;
  courseName: string;
  providerName: string;
  category: string | null;
  dataStatus: DataStatus;
  stale: boolean;
  cancelled: boolean;
  availability: Availability;
  startDate: ISODate | null;
  endDate: ISODate | null;
  weekdays: number[] | null; // null = Mon–Fri
  startTime: string | null;
  endTime: string | null;
  priceIsk: number | null;
  location: (Geo & { label: string | null }) | null;
  eligibility: EligibilityRule;
  registrationOpensAt: string | null;
};

/** Something already in the child's calendar that the optimiser must respect. */
export type FixedItem = {
  key: string; // "session:12" | "manual:3"
  kind: "session" | "manual";
  sessionId?: number;
  courseId?: number | null;
  title: string;
  category: string | null;
  startDate: ISODate;
  endDate: ISODate;
  weekdays: number[] | null;
  startTime: string;
  endTime: string;
  priceIsk: number | null;
  location: (Geo & { label: string | null }) | null;
  /** registered → locked, never moved (REG-6). planned + keep → preserved when regenerating gaps (PLAN-8). */
  locked: boolean;
  personalStatus: "registered" | "planned" | "waitlisted";
};

export type Block = {
  id: number;
  title: string;
  kind: string;
  startDate: ISODate;
  endDate: ISODate;
  allDay: boolean;
  startTime: string | null;
  endTime: string | null;
  countsAsCovered: boolean;
};

export type StrategyKey =
  | "balanced"
  | "budget"
  | "sports"
  | "creative"
  | "max_coverage"
  | "min_travel";

export type PlanItem = {
  key: string;
  source: "fixed" | "kept" | "chosen";
  sessionId: number | null;
  courseId: number | null;
  title: string;
  provider: string | null;
  category: string | null;
  startDate: ISODate;
  endDate: ISODate;
  startTime: string;
  endTime: string;
  priceIsk: number | null;
  travelMinutes: number | null;
  locked: boolean;
  warnings: string[];
  dataStatus: DataStatus | null;
  availability: Availability | null;
};

export type Gap = {
  startDate: ISODate;
  endDate: ISODate;
  days: number;
  uncoveredMinutes: number;
  partial: boolean;
  reason: string;
};

export type ExclusionSummary = Record<string, number>;

export type PlanResult = {
  strategy: StrategyKey;
  title: string;
  description: string;
  items: PlanItem[];
  gaps: Gap[];
  alternatives: PlanItem[];
  totals: {
    costIsk: number;
    costUnknownCount: number;
    requiredMinutes: number;
    coveredMinutes: number;
    coveragePct: number;
    avgTravelMinutes: number | null;
    /** Share of newly chosen courses that match the child's interests (null if no interests set). */
    interestMatchPct: number | null;
    categories: Record<string, number>;
    usesDemoData: boolean;
  };
  excluded: ExclusionSummary;
  warnings: string[];
};

export type OptimizerInput = {
  season: number;
  child: { birthYear: number; grade: number | null; home: Geo | null };
  preferences: Preferences;
  candidates: SessionCandidate[];
  fixed: FixedItem[];
  blocks: Block[];
  /** Session ids the parent marked "not interested" – never placed. */
  notInterested: number[];
  /**
   * Historical demonstration: plan a past season with its (historical) listings. Availability of a
   * past season is not applicable, so it is not used to exclude or warn.
   */
  historicalDemo?: boolean;
};
