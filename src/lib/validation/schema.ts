/**
 * The canonical shape every source adapter produces (structured parser or AI extractor),
 * validated before anything is written to the database. ACC-3
 */
import { z } from "zod";
import { AVAILABILITY } from "@/lib/domain/status";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD");
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "expected HH:MM");
const url = z.string().url();
const availabilityKeys = Object.keys(AVAILABILITY) as [keyof typeof AVAILABILITY, ...(keyof typeof AVAILABILITY)[]];

export const EvidenceSchema = z.object({
  /** Exact quote from the source that supports the value. */
  snippet: z.string().min(1).max(1000),
  /** 0..1 – 1 for structured data, model-reported for AI extraction */
  confidence: z.number().min(0).max(1),
  /** Page the snippet was taken from, when different from the course's sourceUrl. */
  sourceUrl: z.string().url().optional(),
});
export type Evidence = z.infer<typeof EvidenceSchema>;

export const ExtractedSessionSchema = z.object({
  externalKey: z.string().min(1),
  label: z.string().nullable(),
  startDate: isoDate.nullable(),
  endDate: isoDate.nullable(),
  weekdays: z.array(z.number().int().min(1).max(7)).nullable(),
  startTime: hhmm.nullable(),
  endTime: hhmm.nullable(),
  priceIsk: z.number().int().nullable(),
  priceNotes: z.string().nullable(),
  registrationOpensAt: z.string().datetime({ offset: true }).nullable(),
  registrationDeadline: z.string().datetime({ offset: true }).nullable(),
  availability: z.enum(availabilityKeys),
  capacityRemaining: z.number().int().nullable(),
  /** Session-specific registration link, when the provider publishes one per session. */
  registrationUrl: url.nullable().default(null),
});
export type ExtractedSession = z.infer<typeof ExtractedSessionSchema>;

export const ExtractedCourseSchema = z.object({
  externalKey: z.string().min(1),
  name: z.string().min(2).max(300),
  nameEn: z.string().nullable(),
  providerName: z.string().min(2),
  providerWebsite: url.nullable(),
  description: z.string().nullable(),
  category: z.string().nullable(),
  municipality: z.string().nullable(),
  venue: z.string().nullable(),
  address: z.string().nullable(),
  lat: z.number().min(63).max(67).nullable(), // Iceland
  lng: z.number().min(-25).max(-13).nullable(),
  ageMin: z.number().int().nullable(),
  ageMax: z.number().int().nullable(),
  birthYearMin: z.number().int().nullable(),
  birthYearMax: z.number().int().nullable(),
  gradeMin: z.number().int().nullable(),
  gradeMax: z.number().int().nullable(),
  eligibilityText: z.string().nullable(),
  registrationUrl: url.nullable(),
  registrationUrlKind: z.enum(["course", "provider"]).nullable(),
  sourceUrl: url,
  season: z.number().int().nullable(),
  cancelled: z.boolean(),
  sessions: z.array(ExtractedSessionSchema),
  /** field path (e.g. "priceIsk", "sessions.0.startDate") → evidence. ACC-1 */
  evidence: z.record(z.string(), EvidenceSchema),
  method: z.enum(["structured", "ai", "demo", "manual"]),
});
export type ExtractedCourse = z.infer<typeof ExtractedCourseSchema>;

export function emptySession(externalKey: string): ExtractedSession {
  return {
    externalKey,
    label: null,
    startDate: null,
    endDate: null,
    weekdays: null,
    startTime: null,
    endTime: null,
    priceIsk: null,
    priceNotes: null,
    registrationOpensAt: null,
    registrationDeadline: null,
    availability: "unknown",
    capacityRemaining: null,
    registrationUrl: null,
  };
}
