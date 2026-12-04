/**
 * Data validation (Module 5). Pure functions – no I/O – so they are easy to test.
 *  ACC-1 evidence, ACC-2 no invention, ACC-3 schema, ACC-4 duplicates, ACC-5 consistency, ACC-6 conflicts
 */
import { ExtractedCourseSchema, type ExtractedCourse } from "./schema";
import { isValidDate, toMinutes } from "@/lib/domain/dates";

export type Issue = {
  severity: "error" | "warning";
  field: string;
  message: string;
};

export type ValidationResult = {
  ok: boolean;
  course: ExtractedCourse | null;
  issues: Issue[];
  /** Fields whose values were removed because their evidence could not be verified. */
  droppedFields: string[];
};

/** Fields that are facts and therefore require evidence when they are non-null. ACC-1 */
const COURSE_FACT_FIELDS = [
  "ageMin", "ageMax", "birthYearMin", "birthYearMax", "gradeMin", "gradeMax",
  "venue", "address", "registrationUrl", "season",
] as const;
const SESSION_FACT_FIELDS = [
  "startDate", "endDate", "startTime", "endTime", "priceIsk",
  "registrationOpensAt", "registrationDeadline", "capacityRemaining", "registrationUrl",
] as const;

/** Lowercase, collapse whitespace, unify dashes/quotes so quotes can be matched against page text. */
export function normaliseForMatch(s: string): string {
  return s
    .normalize("NFC")
    .toLowerCase()
    .replace(/[‐-―−]/g, "-")
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[“”„‟]/g, '"')
    .replace(/ /g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Validate one extracted course.
 * @param sourceText normalised source text. When given, every evidence snippet must occur in it;
 *        fields whose evidence is missing or not found are set to null (never kept unsupported).
 */
export function validateExtractedCourse(
  raw: unknown,
  opts: { sourceText?: string; season: number; now?: Date } ,
): ValidationResult {
  const issues: Issue[] = [];
  const parsed = ExtractedCourseSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      course: null,
      droppedFields: [],
      issues: parsed.error.issues.map((i) => ({ severity: "error", field: i.path.join("."), message: i.message })),
    };
  }
  const course: ExtractedCourse = structuredClone(parsed.data);
  const dropped: string[] = [];
  const haystack = opts.sourceText ? normaliseForMatch(opts.sourceText) : null;

  // ---- ACC-1: evidence for every factual field (AI output only – structured parsers attach exact cells)
  // AI and manually curated records must quote the source for every fact.
  const requireEvidence = course.method === "ai" || course.method === "manual";
  const checkField = (path: string, value: unknown, clear: () => void) => {
    if (value === null || value === undefined) return;
    const ev = course.evidence[path];
    if (!ev) {
      if (requireEvidence) {
        dropped.push(path);
        clear();
        issues.push({ severity: "warning", field: path, message: "Removed: no supporting evidence quoted." });
      }
      return;
    }
    if (haystack && !haystack.includes(normaliseForMatch(ev.snippet))) {
      dropped.push(path);
      clear();
      delete course.evidence[path];
      issues.push({ severity: "warning", field: path, message: "Removed: quoted evidence does not appear in the source." });
    }
  };
  for (const f of COURSE_FACT_FIELDS) {
    checkField(f, course[f], () => ((course as Record<string, unknown>)[f] = null));
  }
  course.sessions.forEach((s, i) => {
    for (const f of SESSION_FACT_FIELDS) {
      checkField(`sessions.${i}.${f}`, s[f], () => ((s as Record<string, unknown>)[f] = null));
    }
    // availability other than "unknown" is a fact too – never inferred. AV-2
    if (s.availability !== "unknown") {
      checkField(`sessions.${i}.availability`, s.availability, () => (s.availability = "unknown"));
    }
  });

  // ---- ACC-5: logical consistency
  const nowYear = (opts.now ?? new Date()).getUTCFullYear();
  if (course.ageMin != null && (course.ageMin < 0 || course.ageMin > 20)) issues.push(err("ageMin", "Implausible minimum age."));
  if (course.ageMax != null && (course.ageMax < 0 || course.ageMax > 20)) issues.push(err("ageMax", "Implausible maximum age."));
  if (course.ageMin != null && course.ageMax != null && course.ageMin > course.ageMax) issues.push(err("ageMin", "Minimum age is greater than maximum age."));
  if (course.birthYearMin != null && course.birthYearMax != null && course.birthYearMin > course.birthYearMax) issues.push(err("birthYearMin", "Birth-year range is reversed."));
  for (const f of ["birthYearMin", "birthYearMax"] as const) {
    const v = course[f];
    if (v != null && (v < nowYear - 21 || v > nowYear)) issues.push(err(f, "Implausible birth year."));
  }
  if (course.gradeMin != null && course.gradeMax != null && course.gradeMin > course.gradeMax) issues.push(err("gradeMin", "Grade range is reversed."));
  if (course.season != null && (course.season < 2015 || course.season > nowYear + 2)) issues.push(err("season", "Implausible season."));

  // Ages vs birth years, when both are given (allow ±1 for cohort conventions)
  if (course.season != null && course.ageMin != null && course.birthYearMax != null) {
    const impliedAge = course.season - course.birthYearMax;
    if (Math.abs(impliedAge - course.ageMin) > 1)
      issues.push(warn("ageMin", `Age ${course.ageMin} is inconsistent with birth year ${course.birthYearMax}.`));
  }

  course.sessions.forEach((s, i) => {
    const p = `sessions.${i}`;
    if (s.startDate && !isValidDate(s.startDate)) issues.push(err(`${p}.startDate`, "Invalid date."));
    if (s.endDate && !isValidDate(s.endDate)) issues.push(err(`${p}.endDate`, "Invalid date."));
    if (s.startDate && s.endDate && s.endDate < s.startDate) issues.push(err(`${p}.endDate`, "End date is before start date."));
    if (s.startDate && s.endDate && daysBetween(s.startDate, s.endDate) > 92) issues.push(warn(`${p}.endDate`, "Session longer than three months."));
    if (s.startTime && s.endTime && toMinutes(s.endTime) <= toMinutes(s.startTime)) issues.push(err(`${p}.endTime`, "End time is not after start time."));
    if (s.startTime && (toMinutes(s.startTime) < 6 * 60 || toMinutes(s.startTime) > 21 * 60)) issues.push(warn(`${p}.startTime`, "Unusual start time."));
    if (s.priceIsk != null && s.priceIsk < 0) issues.push(err(`${p}.priceIsk`, "Negative price."));
    if (s.priceIsk != null && s.priceIsk > 500_000) issues.push(err(`${p}.priceIsk`, "Implausible price (> 500,000 ISK)."));
    if (s.capacityRemaining != null && s.capacityRemaining < 0) issues.push(err(`${p}.capacityRemaining`, "Negative capacity."));
    if (s.capacityRemaining === 0 && s.availability === "open") issues.push(warn(`${p}.availability`, "Capacity 0 but marked open."));
    if (s.registrationOpensAt && s.registrationDeadline && s.registrationDeadline < s.registrationOpensAt)
      issues.push(err(`${p}.registrationDeadline`, "Registration deadline is before registration opens."));
    if (s.registrationOpensAt && s.startDate && s.registrationOpensAt.slice(0, 10) > s.startDate)
      issues.push(warn(`${p}.registrationOpensAt`, "Registration opens after the session starts."));
    if (course.season != null && s.startDate && Number(s.startDate.slice(0, 4)) !== course.season)
      issues.push(warn(`${p}.startDate`, `Session date is not in season ${course.season}.`));
    if (s.startDate) {
      const month = Number(s.startDate.slice(5, 7));
      if (month < 5 || month > 9) issues.push(warn(`${p}.startDate`, "Session is outside the usual summer months."));
    }
  });

  const ok = !issues.some((i) => i.severity === "error");
  return { ok, course: ok ? course : null, issues, droppedFields: dropped };
}

function err(field: string, message: string): Issue {
  return { severity: "error", field, message };
}
function warn(field: string, message: string): Issue {
  return { severity: "warning", field, message };
}
function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}

// ------------------------------------------------------------------ duplicates (ACC-4)

export function normaliseName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/þ/g, "th")
    .replace(/ð/g, "d")
    .replace(/æ/g, "ae")
    .replace(/ö/g, "o")
    .replace(/\b(20\d\d|sumar|summer|sumarnamskeid|namskeid|course|camp)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Stable identity of a course independent of which source listed it. */
export function dedupeKey(c: { providerName: string; name: string; season: number | null }): string {
  const sortedTokens = (x: string) => normaliseName(x).split(" ").filter(Boolean).sort().join(" ");
  return `${sortedTokens(c.providerName)}|${sortedTokens(c.name)}|${c.season ?? "na"}`;
}

/** Token-set similarity of two course names (0..1). */
export function nameSimilarity(a: string, b: string): number {
  const ta = new Set(normaliseName(a).split(" ").filter(Boolean));
  const tb = new Set(normaliseName(b).split(" ").filter(Boolean));
  if (!ta.size || !tb.size) return 0;
  const inter = [...ta].filter((x) => tb.has(x)).length;
  // Overlap relative to the shorter name: "Fótboltaskóli Vals" vs "Fótboltaskóli Vals – vika 1" = 1.0
  return inter / Math.min(ta.size, tb.size);
}

export type DuplicateCandidate = {
  id: number;
  providerName: string;
  name: string;
  season: number | null;
  venue: string | null;
  eligibility?: (number | null)[]; // [ageMin, ageMax, birthYearMin, birthYearMax, gradeMin, gradeMax]
  sessionDates: { startDate: string | null; endDate: string | null; startTime?: string | null; endTime?: string | null }[];
};

/**
 * Probable duplicates: same provider & season, similar name (ignoring words of the provider's
 * name), overlapping dates or same venue. Variants of one programme for different age groups or
 * different time slots are NOT duplicates. `strong` = near-certain (safe to hide automatically);
 * otherwise the match is only flagged for human review.
 */
export function findProbableDuplicates(
  c: DuplicateCandidate,
  others: DuplicateCandidate[],
): { id: number; similarity: number; strong: boolean }[] {
  const providerTokens = new Set(normaliseName(c.providerName).split(" "));
  const strip = (n: string) => normaliseName(n).split(" ").filter((t) => t && !providerTokens.has(t)).join(" ");
  const out: { id: number; similarity: number; strong: boolean }[] = [];
  for (const o of others) {
    if (o.id === c.id) continue;
    if (normaliseName(o.providerName) !== normaliseName(c.providerName)) continue;
    if (o.season !== c.season) continue;
    const sim = nameSimilarity(strip(c.name), strip(o.name));
    if (sim < 0.75) continue;
    const knownElig = (e?: (number | null)[]) => !!e && e.some((x) => x != null);
    if (knownElig(c.eligibility) && knownElig(o.eligibility) && JSON.stringify(c.eligibility) !== JSON.stringify(o.eligibility)) continue;
    const overlapping = c.sessionDates.flatMap((a) =>
      o.sessionDates.filter((b) => a.startDate && a.endDate && b.startDate && b.endDate && a.startDate <= b.endDate && b.startDate <= a.endDate).map((b) => [a, b] as const),
    );
    const timesDisjoint =
      overlapping.length > 0 &&
      overlapping.every(([a, b]) => a.startTime && a.endTime && b.startTime && b.endTime && (a.endTime <= b.startTime || b.endTime <= a.startTime));
    if (timesDisjoint) continue; // e.g. morning vs afternoon group
    const sameVenue = !!c.venue && !!o.venue && normaliseName(c.venue) === normaliseName(o.venue);
    if (overlapping.length || sameVenue || sim >= 0.9) {
      const strong = sim >= 0.9 && overlapping.length > 0 && overlapping.every(([a, b]) => a.startTime === b.startTime && a.endTime === b.endTime);
      out.push({ id: o.id, similarity: sim, strong });
    }
  }
  return out;
}

// ------------------------------------------------------------------ cross-source conflicts (ACC-6)

export type FieldConflict = { field: string; current: unknown; incoming: unknown };

const COMPARED = ["priceIsk", "startDate", "endDate", "startTime", "endTime", "availability"] as const;

/**
 * Compare an incoming session against the stored one from a *different* authoritative source.
 * A null on either side is "not published", not a disagreement.
 */
export function compareSessions(
  current: Partial<Record<(typeof COMPARED)[number], unknown>>,
  incoming: Partial<Record<(typeof COMPARED)[number], unknown>>,
): FieldConflict[] {
  const out: FieldConflict[] = [];
  for (const f of COMPARED) {
    const a = current[f];
    const b = incoming[f];
    if (a == null || b == null) continue;
    if (f === "availability" && (a === "unknown" || b === "unknown")) continue;
    if (String(a) !== String(b)) out.push({ field: f, current: a, incoming: b });
  }
  return out;
}

/** Decide the data status of a stored listing. ACC-12, ACC-13 */
export function deriveDataStatus(args: {
  method: "structured" | "ai" | "demo" | "manual";
  season: number | null;
  planningSeason: number;
  hasOpenIssues: boolean;
  hasSchedulableSession: boolean;
  lastVerifiedAt: Date | null;
  now: Date;
  staleAfterHours: number;
}): "verified" | "unverified" | "historical" | "demo" {
  if (args.method === "demo") return "demo";
  if (args.season != null && args.season < args.planningSeason) return "historical";
  if (args.season == null) return "unverified";
  if (args.hasOpenIssues || !args.hasSchedulableSession) return "unverified";
  if (!args.lastVerifiedAt) return "unverified";
  const ageH = (args.now.getTime() - args.lastVerifiedAt.getTime()) / 3_600_000;
  if (ageH > args.staleAfterHours) return "unverified";
  return args.method === "manual" ? "unverified" : "verified";
}
