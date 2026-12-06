/**
 * Manually curated course records. Every fact carries the exact quote (`q`) from the source page
 * that supports it. The pipeline re-checks each quote against the page text before storing the
 * value (same rule as AI extraction), so a curator typo cannot introduce an unsupported fact.
 * These records also serve as the hand-checked ground truth for the AI evaluation.
 */
import type { AreaKey } from "@/lib/domain/areas";
import type { Availability } from "@/lib/domain/status";
import { AREAS } from "@/lib/domain/areas";
import { emptySession, type ExtractedCourse, type ExtractedSession } from "@/lib/validation/schema";

export type Q<T> = { v: T; q: string };

export type CuratedSession = {
  key: string;
  label?: string;
  dates?: Q<[string, string]>;
  weekdays?: number[];
  times?: Q<[string, string]>;
  price?: Q<number>;
  priceNotes?: string;
  availability?: Q<Availability>;
  registrationOpensAt?: Q<string>;
  registrationUrl?: Q<string>;
};

export type CuratedCourse = {
  key: string;
  name: string;
  nameEn?: string;
  provider?: string; // overrides the page provider (aggregator pages list many providers)
  providerWebsite?: string;
  category: string;
  description?: string;
  area?: AreaKey; // approximate location (area centroid) assigned by the curator
  venue?: Q<string>;
  ages?: Q<[number | null, number | null]>;
  birthYears?: Q<[number | null, number | null]>;
  grades?: Q<[number | null, number | null]>;
  eligibilityText?: string;
  registrationUrl?: Q<string> & { kind: "course" | "provider" };
  season?: Q<number>;
  sessions: CuratedSession[];
  /**
   * Variants of one activity (same experience, different age group, hours or weeks) share a group:
   * Explore shows them as one card and the activity page lets parents pick the variant. Each variant
   * stays its own course with its own eligibility and sessions. Applied by the seed (courses.group_*).
   */
  group?: { key: string; name: string; nameEn?: string };
  /** Curator's notes on ambiguity – shown in the admin dashboard and the evaluation report. */
  notes?: string[];
};

export type CuratedPage = {
  url: string;
  provider: string;
  providerWebsite?: string;
  municipality: string;
  area?: AreaKey;
  /** Season quote that applies to every course on the page unless the course has its own. */
  season: Q<number>;
  courses: CuratedCourse[];
};

export function curatedToExtracted(page: CuratedPage): ExtractedCourse[] {
  return page.courses.map((c) => {
    const evidence: ExtractedCourse["evidence"] = {};
    const ev = (path: string, q: string | undefined) => {
      if (q) evidence[path] = { snippet: q, confidence: 1, sourceUrl: page.url };
    };
    const season = c.season ?? page.season;
    ev("season", season.q);
    if (c.ages) { ev("ageMin", c.ages.q); ev("ageMax", c.ages.q); }
    if (c.birthYears) { ev("birthYearMin", c.birthYears.q); ev("birthYearMax", c.birthYears.q); }
    if (c.grades) { ev("gradeMin", c.grades.q); ev("gradeMax", c.grades.q); }
    if (c.venue) ev("venue", c.venue.q);
    if (c.registrationUrl) ev("registrationUrl", c.registrationUrl.q);
    const area = c.area ?? page.area;
    const sessions: ExtractedSession[] = c.sessions.map((s, i) => {
      const x = emptySession(s.key);
      x.label = s.label ?? null;
      if (s.dates) { [x.startDate, x.endDate] = s.dates.v; ev(`sessions.${i}.startDate`, s.dates.q); ev(`sessions.${i}.endDate`, s.dates.q); }
      if (s.times) { [x.startTime, x.endTime] = s.times.v; ev(`sessions.${i}.startTime`, s.times.q); ev(`sessions.${i}.endTime`, s.times.q); }
      if (s.price) { x.priceIsk = s.price.v; ev(`sessions.${i}.priceIsk`, s.price.q); }
      if (s.availability) { x.availability = s.availability.v; ev(`sessions.${i}.availability`, s.availability.q); }
      if (s.registrationOpensAt) { x.registrationOpensAt = s.registrationOpensAt.v; ev(`sessions.${i}.registrationOpensAt`, s.registrationOpensAt.q); }
      if (s.registrationUrl) { x.registrationUrl = s.registrationUrl.v; ev(`sessions.${i}.registrationUrl`, s.registrationUrl.q); }
      x.weekdays = s.weekdays ?? null;
      x.priceNotes = s.priceNotes ?? null;
      return x;
    });
    return {
      externalKey: `curated:${page.url}#${c.key}`,
      name: c.name,
      nameEn: c.nameEn ?? null,
      providerName: c.provider ?? page.provider,
      providerWebsite: c.providerWebsite ?? (c.provider ? null : page.providerWebsite ?? null),
      description: c.description ?? null,
      category: c.category,
      municipality: area ? AREAS[area].municipality : page.municipality,
      venue: c.venue?.v ?? null,
      address: null,
      lat: area ? AREAS[area].lat : null,
      lng: area ? AREAS[area].lng : null,
      ageMin: c.ages?.v[0] ?? null,
      ageMax: c.ages?.v[1] ?? null,
      birthYearMin: c.birthYears?.v[0] ?? null,
      birthYearMax: c.birthYears?.v[1] ?? null,
      gradeMin: c.grades?.v[0] ?? null,
      gradeMax: c.grades?.v[1] ?? null,
      eligibilityText: c.eligibilityText ?? null,
      registrationUrl: c.registrationUrl?.v ?? null,
      registrationUrlKind: c.registrationUrl?.kind ?? null,
      sourceUrl: page.url,
      season: season.v,
      cancelled: false,
      sessions,
      evidence,
      method: "manual",
    } satisfies ExtractedCourse;
  });
}
