/**
 * AI extraction evaluation against the manually curated ground truth.
 *
 * For every case, the archived page text is sent to the AI extractor, the output goes through the
 * same validator as production (quotes must appear in the page), and each field is compared with
 * the curated value:
 *   correct      both set and equal
 *   wrong        both set, different
 *   missed       curated value set, AI left it empty (or it was dropped by validation)
 *   extra        curated value empty (not stated / ambiguous), AI produced a value
 *   correctNull  both empty
 * Precision = correct / (correct + wrong + extra); recall = correct / (correct + wrong + missed).
 */
import { curatedToExtracted, type CuratedPage } from "@/lib/curated/types";
import { readSnapshot } from "@/lib/ingestion/snapshots";
import { validateExtractedCourse, nameSimilarity } from "@/lib/validation/checks";
import type { ExtractedCourse, ExtractedSession } from "@/lib/validation/schema";

export const COURSE_FIELDS = ["ageMin", "ageMax", "birthYearMin", "birthYearMax", "gradeMin", "gradeMax", "registrationUrl", "season"] as const;
export const SESSION_FIELDS = ["startDate", "endDate", "startTime", "endTime", "priceIsk", "availability", "registrationUrl"] as const;
type Outcome = "correct" | "wrong" | "missed" | "extra" | "correctNull";

export type EvalCase = {
  id: string;
  title: string;
  url: string;
  synthetic: boolean;
  /** What this case tests (shown in the report). */
  tests: string[];
  text: string;
  truth: ExtractedCourse[];
};

export type FieldResult = { course: string; session: string | null; field: string; truth: unknown; predicted: unknown; outcome: Outcome };

export type CaseResult = {
  id: string;
  title: string;
  synthetic: boolean;
  tests: string[];
  truthCourses: number;
  matchedCourses: number;
  extraCourses: string[];
  truthSessions: number;
  matchedSessions: number;
  extraSessions: number;
  droppedByValidator: number;
  rejectedRecords: number;
  fields: FieldResult[];
  usage?: { inputTokens: number; outputTokens: number; costUsd: number | null; durationMs: number; model: string };
  error?: string;
};

function normUrl(u: unknown): unknown {
  if (typeof u !== "string") return u ?? null;
  try {
    const x = new URL(u);
    for (const k of [...x.searchParams.keys()]) if (/^(fbclid|utm_|returnTo)/.test(k)) x.searchParams.delete(k);
    return (x.origin + x.pathname).replace(/\/$/, "") + (x.search ? x.search : "");
  } catch {
    return u;
  }
}

function compare(field: string, t: unknown, p: unknown): Outcome {
  const norm = (v: unknown) => (field.toLowerCase().includes("url") ? normUrl(v) : v ?? null);
  const a = norm(t);
  const b = norm(p);
  if (a == null && (b == null || (field === "availability" && b === "unknown"))) return "correctNull";
  if (field === "availability" && a === "unknown") return b == null || b === "unknown" ? "correctNull" : "extra";
  if (a == null) return "extra";
  if (b == null || (field === "availability" && b === "unknown")) return "missed";
  return String(a) === String(b) ? "correct" : "wrong";
}

function matchSessions(truth: ExtractedSession[], pred: ExtractedSession[]): [ExtractedSession, ExtractedSession | null][] {
  const used = new Set<number>();
  return truth.map((t) => {
    let best = -1;
    let bestScore = 0;
    pred.forEach((p, i) => {
      if (used.has(i)) return;
      let score = 0;
      if (t.startDate && p.startDate === t.startDate) score += 4;
      if (t.endDate && p.endDate === t.endDate) score += 2;
      if (t.startTime && p.startTime === t.startTime) score += 2;
      if (t.priceIsk != null && p.priceIsk === t.priceIsk) score += 1;
      if (!t.startDate && !p.startDate) score += 1;
      if (score > bestScore) { bestScore = score; best = i; }
    });
    if (best >= 0 && bestScore >= 3) { used.add(best); return [t, pred[best]]; }
    if (best >= 0 && !t.startDate && bestScore >= 1) { used.add(best); return [t, pred[best]]; }
    return [t, null];
  });
}

/** Score one case given the AI's (already validated) output. Pure – unit-testable without the API. */
export function scoreCase(c: EvalCase, predictedRaw: ExtractedCourse[]): Omit<CaseResult, "usage" | "error"> {
  let dropped = 0;
  let rejected = 0;
  const predicted: ExtractedCourse[] = [];
  for (const p of predictedRaw) {
    const v = validateExtractedCourse(p, { sourceText: c.text, season: 2026, now: new Date("2026-11-24") });
    dropped += v.droppedFields.length;
    if (v.ok && v.course) predicted.push(v.course);
    else rejected++;
  }
  const fields: FieldResult[] = [];
  const usedPred = new Set<number>();
  let matchedCourses = 0;
  let truthSessions = 0;
  let matchedSessions = 0;
  let extraSessions = 0;
  for (const t of c.truth) {
    let bi = -1;
    let bs = 0;
    predicted.forEach((p, i) => {
      if (usedPred.has(i)) return;
      let s = nameSimilarity(t.name, p.name);
      // age-group / variant disambiguation
      if (t.ageMin != null && p.ageMin === t.ageMin) s += 0.3;
      if (t.birthYearMin != null && p.birthYearMin === t.birthYearMin) s += 0.3;
      const ts = t.sessions[0];
      if (ts?.startTime && p.sessions.some((x) => x.startTime === ts.startTime)) s += 0.2;
      if (s > bs) { bs = s; bi = i; }
    });
    const p = bs >= 0.5 ? predicted[bi] : null;
    if (p) { usedPred.add(bi); matchedCourses++; }
    for (const f of COURSE_FIELDS) fields.push({ course: t.name, session: null, field: f, truth: t[f], predicted: p ? p[f] : null, outcome: compare(f, t[f], p ? p[f] : null) });
    const pairs = matchSessions(t.sessions, p?.sessions ?? []);
    truthSessions += t.sessions.length;
    matchedSessions += pairs.filter(([, x]) => x).length;
    extraSessions += Math.max(0, (p?.sessions.length ?? 0) - pairs.filter(([, x]) => x).length);
    for (const [ts, ps] of pairs) {
      for (const f of SESSION_FIELDS) {
        fields.push({ course: t.name, session: ts.label ?? ts.startDate, field: f, truth: ts[f], predicted: ps ? ps[f] : null, outcome: compare(f, ts[f], ps ? ps[f] : null) });
      }
    }
  }
  return {
    id: c.id,
    title: c.title,
    synthetic: c.synthetic,
    tests: c.tests,
    truthCourses: c.truth.length,
    matchedCourses,
    extraCourses: predicted.filter((_, i) => !usedPred.has(i)).map((x) => x.name),
    truthSessions,
    matchedSessions,
    extraSessions,
    droppedByValidator: dropped,
    rejectedRecords: rejected,
    fields,
  };
}

export function summarise(results: CaseResult[]) {
  const all = results.flatMap((r) => r.fields);
  const count = (o: Outcome, f?: string) => all.filter((x) => x.outcome === o && (!f || x.field === f)).length;
  const metrics = (f?: string) => {
    const c = count("correct", f), w = count("wrong", f), m = count("missed", f), e = count("extra", f), cn = count("correctNull", f);
    return {
      correct: c, wrong: w, missed: m, extra: e, correctNull: cn,
      precision: c + w + e ? Math.round((c / (c + w + e)) * 1000) / 10 : null,
      recall: c + w + m ? Math.round((c / (c + w + m)) * 1000) / 10 : null,
    };
  };
  const fieldNames = [...new Set(all.map((x) => x.field))];
  return {
    cases: results.length,
    failedCases: results.filter((r) => r.error).length,
    overall: metrics(),
    byField: Object.fromEntries(fieldNames.map((f) => [f, metrics(f)])),
    courses: { truth: results.reduce((a, r) => a + r.truthCourses, 0), matched: results.reduce((a, r) => a + r.matchedCourses, 0), extra: results.reduce((a, r) => a + r.extraCourses.length, 0) },
    sessions: { truth: results.reduce((a, r) => a + r.truthSessions, 0), matched: results.reduce((a, r) => a + r.matchedSessions, 0), extra: results.reduce((a, r) => a + r.extraSessions, 0) },
    droppedByValidator: results.reduce((a, r) => a + r.droppedByValidator, 0),
    rejectedRecords: results.reduce((a, r) => a + r.rejectedRecords, 0),
    usage: {
      inputTokens: results.reduce((a, r) => a + (r.usage?.inputTokens ?? 0), 0),
      outputTokens: results.reduce((a, r) => a + (r.usage?.outputTokens ?? 0), 0),
      costUsd: Math.round(results.reduce((a, r) => a + (r.usage?.costUsd ?? 0), 0) * 10000) / 10000,
      durationMs: results.reduce((a, r) => a + (r.usage?.durationMs ?? 0), 0),
    },
  };
}

// ------------------------------------------------------------------ cases

const REAL_TESTS: Record<string, string[]> = {
  "vikingur.is": ["multiple sessions on one page", "Icelandic date formats", "different prices per week", "birth-year + age eligibility", "registration opening time"],
  "hafnarborg.is": ["English-language page", "different times per age group", "price depends on number of days"],
  "menning.kopavogur.is": ["missing price", "month typo (\"júli\")"],
  "gardabaer.is": ["many providers on one page", "ambiguous eligibility (\"grunnskólaaldur\")", "grade-based eligibility", "courses without dates (must not invent)"],
  "dalir.is": ["year only in page title", "different hours on Fridays"],
  "tfk.is": ["half-day vs full-day prices", "per-session registration links"],
  "grotta.is": ["~50 sessions on one page", "typos in birth years (\"216-2017\", \"2012-215\")", "4-day vs 5-day prices", "missing hours"],
  "gkg.is": ["price by number of days", "ambiguous time slots"],
  "hunabyggd.is": ["PDF source", "internally conflicting hours and birth years", "search snippet disagreed with source (4.000 vs 3.000 kr)"],
  "visitreykjavik.is": ["English event page", "only Morning/Afternoon published (times must stay empty)"],
  "kopavogur.is": ["weekly price without session dates"],
};

export function buildCases(pages: CuratedPage[]): EvalCase[] {
  const cases: EvalCase[] = [];
  for (const p of pages) {
    const snap = readSnapshot(p.url);
    if (!snap) continue;
    const host = new URL(p.url).host.replace(/^www\./, "");
    cases.push({ id: host, title: `${p.provider} – ${host}`, url: p.url, synthetic: false, tests: REAL_TESTS[host] ?? [], text: snap.text, truth: curatedToExtracted(p) });
  }
  // Synthetic variants of real pages (clearly labelled) for situations no archived page shows.
  const vik = cases.find((c) => c.id === "vikingur.is");
  if (vik) {
    const truth = structuredClone(vik.truth);
    truth[0].sessions[2].availability = "sold_out";
    cases.push({ id: "synthetic-soldout", title: "Synthetic: Víkingur page with week 3 marked \"Uppselt\"", url: vik.url, synthetic: true, tests: ["sold-out course (explicit)"], text: vik.text.replace("Vika 3\n22. - 26. Júní\n15.000 kr.", "Vika 3\n22. - 26. Júní\n15.000 kr. – Uppselt"), truth });
  }
  const dal = cases.find((c) => c.id === "dalir.is");
  if (dal) {
    const truth = structuredClone(dal.truth);
    truth[0].sessions.forEach((s) => (s.priceIsk = 21000));
    cases.push({ id: "synthetic-changed", title: "Synthetic: Dalabyggð page with the weekly price changed to 21.000 kr", url: dal.url, synthetic: true, tests: ["changed information (price update)"], text: dal.text.replace("19.500 krónur", "21.000 krónur"), truth });
  }
  const haf = cases.find((c) => c.id === "hafnarborg.is");
  if (haf) {
    const truth = structuredClone(haf.truth);
    truth.forEach((c) => c.sessions.forEach((s) => (s.priceIsk = null)));
    cases.push({ id: "synthetic-noprice", title: "Synthetic: Hafnarborg page with the fee sentence removed", url: haf.url, synthetic: true, tests: ["missing information (price must stay empty)"], text: haf.text.replace(/The fee is[^\n]*\n/, ""), truth });
  }
  return cases;
}
