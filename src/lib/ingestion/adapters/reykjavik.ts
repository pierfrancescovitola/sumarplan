/**
 * Reykjavíkurborg – summer programmes (reykjavik.is). Access method: structured HTML.
 *
 * Verified 2026-11-24 (ING-1):
 *  - https://reykjavik.is/sumarnamskeid (Icelandic original of /en/summer-programs) is server-rendered
 *    HTML: one <h2> section per programme with ages and registration links (sumar.vala.is / abler.io).
 *  - https://reykjavik.is/gjaldskrar/fristundaheimili-felagsmidstodvar has the summer fee table
 *    ("Gjaldskrá sumarstarfs <year>") as HTML tables.
 *  - robots.txt does not disallow these paths. No public API was found.
 *  - The pages publish ages, weekly price and daily hours, but NOT session dates, birth years,
 *    registration windows or availability – those fields stay NULL. ACC-2
 */
import { groupIsk } from "@/lib/format";
import * as cheerio from "cheerio";
import type { SourceAdapter, AdapterOutcome } from "../types";
import { politeFetch } from "../http";
import { parseIskAmount } from "../html";
import { emptySession, type ExtractedCourse } from "@/lib/validation/schema";
import { guessCategory } from "@/lib/domain/taxonomy";

export const RVK_PROGRAMS_URL = "https://reykjavik.is/sumarnamskeid";
export const RVK_FEES_URL = "https://reykjavik.is/gjaldskrar/fristundaheimili-felagsmidstodvar";

type Section = { heading: string; paragraphs: string[]; links: { text: string; href: string }[] };

const SKIP_HEADINGS = /^(aðalvalmynd|footer|main menu)$/i;

export function parseProgramSections(html: string, baseUrl: string): Section[] {
  const $ = cheerio.load(html);
  const out: Section[] = [];
  $("h2").each((_, el) => {
    const heading = $(el).text().replace(/\s+/g, " ").trim();
    if (!heading || SKIP_HEADINGS.test(heading)) return;
    const block = $(el).closest("[id^=section-]").first();
    if (!block.length) return;
    const paragraphs = block
      .find("p")
      .map((__, p) => $(p).text().replace(/ /g, " ").replace(/\s+/g, " ").trim())
      .get()
      .filter((t) => t.length > 1);
    const links = block
      .find("a[href]")
      .map((__, a) => ({ text: $(a).text().replace(/\s+/g, " ").trim(), href: new URL($(a).attr("href")!, baseUrl).toString() }))
      .get();
    out.push({ heading, paragraphs: [...new Set(paragraphs)], links });
  });
  return out;
}

/** "6–9 ára", "9-16 ára", "8 og 9 ára" → first age range found, with the exact quote. */
export function findAgeRange(text: string): { min: number; max: number; quote: string } | null {
  const m = /(\d{1,2})\s*(?:[–-]|og)\s*(\d{1,2})\s*ára/.exec(text);
  if (!m) return null;
  return { min: Number(m[1]), max: Number(m[2]), quote: m[0] };
}

export type FeeTable = {
  season: number | null;
  seasonQuote: string | null;
  weekly: { days: number; time: string | null; price: number; rowText: string }[];
};

export function parseFeeTable(html: string): FeeTable {
  const $ = cheerio.load(html);
  const text = $("body").text().replace(/\s+/g, " ");
  const sm = /Gjaldskrá sumarstarfs\s+(20\d\d)/.exec(text);
  const weekly: FeeTable["weekly"] = [];
  $("tr").each((_, tr) => {
    const cells = $(tr).find("td,th").map((__, c) => $(c).text().replace(/\s+/g, " ").trim()).get();
    if (cells.length < 3) return;
    const m = /^Sumarnámskeið\s+6\s*[-–]\s*9 ára\s*-\s*(\d)\s*dag/.exec(cells[0]);
    if (!m) return;
    const price = parseIskAmount(cells[2]);
    if (price == null) return;
    weekly.push({ days: Number(m[1]), time: cells[1] || null, price, rowText: cells.join(" | ") });
  });
  return { season: sm ? Number(sm[1]) : null, seasonQuote: sm ? sm[0] : null, weekly };
}

/** "Kl. 8:30-16:30" → ["08:30","16:30"] */
export function parseTimeRange(s: string): [string, string] | null {
  const m = /(\d{1,2})[:.](\d{2})\s*[-–]\s*(\d{1,2})[:.](\d{2})/.exec(s);
  if (!m) return null;
  return [`${m[1].padStart(2, "0")}:${m[2]}`, `${m[3].padStart(2, "0")}:${m[4]}`];
}

export function buildReykjavikCourses(programsHtml: string, fees: FeeTable | null): ExtractedCourse[] {
  const sections = parseProgramSections(programsHtml, RVK_PROGRAMS_URL);
  return sections.map((sec, idx) => {
    const fullText = sec.paragraphs.join(" ");
    const evidence: ExtractedCourse["evidence"] = {};
    const age = findAgeRange(fullText);
    if (age) {
      evidence.ageMin = { snippet: age.quote, confidence: 1 };
      evidence.ageMax = { snippet: age.quote, confidence: 1 };
    }
    const reg =
      sec.links.find((l) => /^(skráning|sækja um)/i.test(l.text) && /vala\.is|abler\.io/.test(l.href)) ??
      sec.links.find((l) => /^(skráning|sækja um)/i.test(l.text));
    if (reg) evidence.registrationUrl = { snippet: `${reg.text} [${reg.href}]`, confidence: 1 };

    const course: ExtractedCourse = {
      externalKey: `rvk-sumar-${idx}-${sec.heading}`,
      name: sec.heading,
      nameEn: null,
      providerName: "Reykjavíkurborg",
      providerWebsite: "https://reykjavik.is",
      description: sec.paragraphs[0] ?? null,
      category: guessCategory(`${sec.heading} ${fullText}`) ?? "day_camp",
      municipality: "Reykjavík",
      venue: null,
      address: null,
      lat: null,
      lng: null,
      ageMin: age?.min ?? null,
      ageMax: age?.max ?? null,
      birthYearMin: null,
      birthYearMax: null,
      gradeMin: null,
      gradeMax: null,
      eligibilityText: age ? age.quote : null,
      registrationUrl: reg?.href ?? null,
      // These are registration-system login pages, not course-specific links. REG-2
      registrationUrlKind: reg ? "provider" : null,
      sourceUrl: RVK_PROGRAMS_URL,
      season: null, // the programme page does not state a year
      cancelled: false,
      sessions: [],
      evidence,
      method: "structured",
    };

    // The frístundaheimili 6–9 summer programme is priced per week in the city's fee table.
    if (fees && age && age.min === 6 && age.max === 9 && /frístundaheimil/i.test(fullText)) {
      const five = fees.weekly.find((w) => w.days === 5);
      if (five && fees.season) {
        course.season = fees.season;
        evidence.season = { snippet: fees.seasonQuote!, confidence: 1, sourceUrl: RVK_FEES_URL };
        const s = emptySession(`weekly-5-days-${fees.season}`);
        s.label = "Weekly enrolment, 5 days (dates set per frístundaheimili)";
        const times = five.time ? parseTimeRange(five.time) : null;
        if (times) {
          [s.startTime, s.endTime] = times;
          evidence["sessions.0.startTime"] = { snippet: five.time!, confidence: 1, sourceUrl: RVK_FEES_URL };
          evidence["sessions.0.endTime"] = { snippet: five.time!, confidence: 1, sourceUrl: RVK_FEES_URL };
        }
        s.priceIsk = five.price;
        evidence["sessions.0.priceIsk"] = { snippet: five.rowText, confidence: 1, sourceUrl: RVK_FEES_URL };
        s.priceNotes = fees.weekly
          .filter((w) => w.days !== 5)
          .map((w) => `${w.days} day${w.days > 1 ? "s" : ""}: ${groupIsk(w.price)} kr.`)
          .join(" · ");
        course.sessions = [s];
      }
    }
    return course;
  });
}

export const reykjavikAdapter: SourceAdapter = {
  key: "reykjavik",
  async refresh(ctx): Promise<AdapterOutcome> {
    const programs = await politeFetch(RVK_PROGRAMS_URL, { sourceId: ctx.source.id, jobRunId: ctx.jobRunId, force: ctx.force });
    const fees = await politeFetch(RVK_FEES_URL, { sourceId: ctx.source.id, jobRunId: ctx.jobRunId, force: ctx.force });
    const unchanged =
      !ctx.force &&
      programs.lastExtractedHash === programs.hash &&
      fees.lastExtractedHash === fees.hash;
    if (unchanged) {
      ctx.log("Both pages unchanged since last extraction – skipping extraction.");
      return { courses: [], unchangedUrls: [RVK_PROGRAMS_URL, RVK_FEES_URL], warnings: [] };
    }
    if (!programs.body) throw new Error("Programme page returned no HTML.");
    const feeTable = fees.body ? parseFeeTable(fees.body) : null;
    const warnings: string[] = [];
    if (!feeTable?.weekly.length) warnings.push("Fee table not found or its format changed – prices not updated.");
    const courses = buildReykjavikCourses(programs.body, feeTable);
    if (!courses.length) warnings.push("No programme sections found – the page layout may have changed.");
    return {
      courses,
      unchangedUrls: [],
      warnings,
      processed: [
        { url: RVK_PROGRAMS_URL, hash: programs.hash },
        { url: RVK_FEES_URL, hash: fees.hash },
      ],
    };
  },
};
