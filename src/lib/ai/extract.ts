/**
 * AI-powered extraction of course information from unstructured Icelandic sources
 * (HTML text, tables, PDFs). Module 4. ING-4, ACC-1, ACC-2
 *
 * Every factual value comes with a verbatim quote. The validator (lib/validation/checks.ts)
 * then checks each quote against the source text and drops any value whose quote is not found,
 * so a hallucinated value cannot reach the database.
 */
import { z } from "zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { getAnthropic, fallbackOptions } from "./client";
import { config } from "@/lib/config";
import { CATEGORY_KEYS } from "@/lib/domain/taxonomy";
import { AVAILABILITY } from "@/lib/domain/status";
import type { ExtractedCourse, ExtractedSession } from "@/lib/validation/schema";

const fact = <T extends z.ZodTypeAny>(t: T) =>
  z.object({
    value: t.nullable(),
    quote: z.string().nullable().describe("Exact text copied from the source that states this value, or null."),
  });

const AiSession = z.object({
  label: z.string().nullable().describe("e.g. 'Vika 1' or '14.–18. júní'"),
  startDate: fact(z.string().describe("YYYY-MM-DD")),
  endDate: fact(z.string().describe("YYYY-MM-DD")),
  weekdays: z.array(z.number().int()).nullable().describe("ISO weekdays 1=Mon..7=Sun if stated, else null"),
  startTime: fact(z.string().describe("HH:MM 24h")),
  endTime: fact(z.string().describe("HH:MM 24h")),
  priceIsk: fact(z.number().int()),
  priceNotes: z.string().nullable(),
  registrationOpensAt: fact(z.string().describe("ISO 8601 date-time with offset, e.g. 2027-04-01T10:00:00+00:00")),
  registrationDeadline: fact(z.string().describe("ISO 8601 date-time with offset")),
  availability: fact(z.enum(Object.keys(AVAILABILITY) as [string, ...string[]])),
  capacityRemaining: fact(z.number().int()),
  registrationUrl: fact(z.string().describe("Absolute URL of a registration link specific to this session, if one is published")),
});

const AiCourse = z.object({
  name: z.string().describe("Original course name exactly as published (do not translate)"),
  nameEn: z.string().nullable().describe("Short English translation of the name, for display only"),
  provider: z.string().describe("Organisation running the course, original name"),
  description: z.string().nullable().describe("1–3 sentence description in the original language"),
  category: z.enum(CATEGORY_KEYS as [string, ...string[]]).nullable(),
  municipality: fact(z.string()),
  venue: fact(z.string()),
  address: fact(z.string()),
  ageMin: fact(z.number().int()),
  ageMax: fact(z.number().int()),
  birthYearMin: fact(z.number().int()),
  birthYearMax: fact(z.number().int()),
  gradeMin: fact(z.number().int()),
  gradeMax: fact(z.number().int()),
  eligibilityText: z.string().nullable().describe("The eligibility sentence as published"),
  season: fact(z.number().int().describe("Summer year the course runs, only if stated or evident from explicit dates")),
  registrationUrl: fact(z.string().describe("Absolute URL")),
  registrationUrlIsCourseSpecific: z.boolean(),
  cancelled: z.boolean(),
  sessions: z.array(AiSession),
  confidence: z.number().describe("0..1 overall confidence that the extraction is correct"),
});

const AiExtraction = z.object({
  pageIsAboutChildrensCourses: z.boolean(),
  courses: z.array(AiCourse),
  notes: z.string().nullable().describe("Anything ambiguous a human reviewer should know"),
});

const SYSTEM = `You extract structured information about children's summer courses in Iceland from web pages and documents (mostly in Icelandic).

Rules – accuracy is more important than completeness:
- NEVER guess or invent. If a value is not explicitly stated, set value AND quote to null.
- For every non-null value, "quote" must be copied verbatim (same spelling, Icelandic characters, punctuation) from the source, short (a few words up to one sentence), and must actually state the value.
- Keep course and provider names in the original language.
- Dates: convert Icelandic dates ("14. júní", "14.–18. júní 2027") to YYYY-MM-DD. If the year is not stated anywhere for that date, leave the date null.
- Times: "kl. 9–12" → 09:00 and 12:00; "kl. 8:30-16:30" → 08:30 and 16:30.
- Prices: "16.173 kr." → 16173 (Icelandic uses "." as thousands separator). Put discounts and conditions in priceNotes.
- Ages: "6–9 ára" → ageMin 6, ageMax 9. Birth years: "börn fædd 2016–2018" → birthYearMin 2016, birthYearMax 2018. Grades: "1.–4. bekkur" → gradeMin 1, gradeMax 4.
- Availability: only from explicit statements. "Uppselt"/"Fullt" → sold_out, "Biðlisti" → waitlist, "Fá pláss laus"/"örfá pláss" → limited, "Skráning hafin/opin" → open, "Skráning hefst <date>" → not_yet_open, "Skráningu lokið/lokað" → closed, "Fellur niður"/"Aflýst" → cancelled. Otherwise availability value is "unknown" with quote null. Never infer availability from the course merely being listed.
- capacityRemaining only if a number of remaining places is explicitly published.
- Each separately dated run (week) of a course is a separate session.
- If the page is not about children's/youth courses, return an empty list.`;

export type AiExtractionResult = {
  courses: ExtractedCourse[];
  notes: string | null;
  usage: { inputTokens: number; outputTokens: number };
  model: string;
  /** The structured output exactly as returned by the model (before validation). */
  raw: unknown;
  durationMs: number;
};

export async function extractCoursesWithAI(input: {
  url: string;
  text?: string; // page text (HTML already reduced to text)
  pdf?: Buffer;
  providerHint?: string;
  planningSeason: number;
}): Promise<AiExtractionResult> {
  const client = getAnthropic();
  const content: Array<Record<string, unknown>> = [];
  if (input.pdf) {
    content.push({
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data: input.pdf.toString("base64") },
    });
  }
  content.push({
    type: "text",
    text:
      `Source URL: ${input.url}\n` +
      (input.providerHint ? `Provider (from our source registry): ${input.providerHint}\n` : "") +
      `We are planning for summer ${input.planningSeason}; record the season exactly as the source states it.\n\n` +
      (input.text ? `<source>\n${input.text}\n</source>` : "Extract from the attached document."),
  });

  const started = Date.now();
  const response = await client.beta.messages.parse({
    model: config.ai.model,
    max_tokens: 16000,
    system: SYSTEM,
    messages: [{ role: "user", content: content as never }],
    output_config: { format: betaZodOutputFormat(AiExtraction), effort: "medium" },
    ...fallbackOptions(),
  });

  if (response.stop_reason === "refusal") throw new Error("AI declined to process this page.");
  if (response.stop_reason === "max_tokens") throw new Error("AI output was truncated (page too large); split the source.");
  const parsed = response.parsed_output;
  if (!parsed) throw new Error("AI returned output that did not match the extraction schema.");

  const courses = parsed.pageIsAboutChildrensCourses ? parsed.courses.map((c, i) => toExtracted(c, i, input.url)) : [];
  return {
    courses,
    notes: parsed.notes,
    usage: { inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens },
    model: response.model,
    raw: parsed,
    durationMs: Date.now() - started,
  };
}

type AiCourseT = z.infer<typeof AiCourse>;

function absolutise(href: string | null, base: string): string | null {
  if (!href) return null;
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}

/** Map the AI shape to the canonical ExtractedCourse with an evidence map. */
export function toExtracted(c: AiCourseT, index: number, url: string): ExtractedCourse {
  const evidence: ExtractedCourse["evidence"] = {};
  const conf = Math.max(0, Math.min(1, c.confidence));
  const take = <T>(path: string, f: { value: T | null; quote: string | null }): T | null => {
    if (f.value != null && f.quote) evidence[path] = { snippet: f.quote, confidence: conf };
    return f.value;
  };
  const sessions: ExtractedSession[] = c.sessions.map((s, i) => {
    const startDate = take(`sessions.${i}.startDate`, s.startDate);
    return {
      externalKey: `${startDate ?? "nodate"}-${i}`,
      label: s.label,
      startDate,
      endDate: take(`sessions.${i}.endDate`, s.endDate),
      weekdays: s.weekdays,
      startTime: take(`sessions.${i}.startTime`, s.startTime),
      endTime: take(`sessions.${i}.endTime`, s.endTime),
      priceIsk: take(`sessions.${i}.priceIsk`, s.priceIsk),
      priceNotes: s.priceNotes,
      registrationOpensAt: take(`sessions.${i}.registrationOpensAt`, s.registrationOpensAt),
      registrationDeadline: take(`sessions.${i}.registrationDeadline`, s.registrationDeadline),
      availability: (take(`sessions.${i}.availability`, s.availability) ?? "unknown") as ExtractedSession["availability"],
      capacityRemaining: take(`sessions.${i}.capacityRemaining`, s.capacityRemaining),
      registrationUrl: absolutise(take(`sessions.${i}.registrationUrl`, s.registrationUrl), url),
    };
  });
  const registrationUrl = absolutise(take("registrationUrl", c.registrationUrl), url);
  return {
    externalKey: `${url}#${index}`,
    name: c.name,
    nameEn: c.nameEn,
    providerName: c.provider,
    providerWebsite: null,
    description: c.description,
    category: c.category,
    municipality: take("municipality", c.municipality),
    venue: take("venue", c.venue),
    address: take("address", c.address),
    lat: null,
    lng: null,
    ageMin: take("ageMin", c.ageMin),
    ageMax: take("ageMax", c.ageMax),
    birthYearMin: take("birthYearMin", c.birthYearMin),
    birthYearMax: take("birthYearMax", c.birthYearMax),
    gradeMin: take("gradeMin", c.gradeMin),
    gradeMax: take("gradeMax", c.gradeMax),
    eligibilityText: c.eligibilityText,
    registrationUrl,
    registrationUrlKind: registrationUrl ? (c.registrationUrlIsCourseSpecific ? "course" : "provider") : null,
    sourceUrl: url,
    season: take("season", c.season),
    cancelled: c.cancelled,
    sessions,
    evidence,
    method: "ai",
  };
}
