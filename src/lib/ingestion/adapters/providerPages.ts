/**
 * Generic adapter for provider pages, announcements and PDFs (clubs, museums, municipalities …).
 * Adding a provider = adding its URL(s) to a source's config; no new code. ING-5
 *
 *   config: { urls: string[], providerHint?: string, render?: boolean }
 *
 * Hybrid pipeline per URL (JOB-4):
 *   1. fetch (plain HTTP; headless browser when `render: true` – JS-rendered sites, robots permitting)
 *   2. change detection – unchanged content since the last successful extraction is skipped (JOB-3)
 *   3. structured data (schema.org JSON-LD) when present
 *   4. AI extraction for unstructured HTML / tables / PDFs; every value must quote the source
 */
import type { SourceAdapter, AdapterOutcome, ExtractionRecord } from "../types";
import { politeFetch } from "../http";
import { htmlToText, jsonLdBlocks } from "../html";
import { pdfToText } from "../pdf";
import { renderPage } from "../browser";
import { aiAvailable, describeAiError } from "@/lib/ai/client";
import { extractCoursesWithAI } from "@/lib/ai/extract";
import { estimateCostUsd } from "@/lib/ai/cost";
import { emptySession, type ExtractedCourse } from "@/lib/validation/schema";
import { guessCategory } from "@/lib/domain/taxonomy";

type Cfg = { urls?: string[]; providerHint?: string; render?: boolean };

export const providerPagesAdapter: SourceAdapter = {
  key: "provider_pages",
  async refresh(ctx): Promise<AdapterOutcome> {
    const cfg = (ctx.source.config ?? {}) as Cfg;
    const urls = cfg.urls?.length ? cfg.urls : [ctx.source.url];
    const out: AdapterOutcome = { courses: [], unchangedUrls: [], warnings: [], processed: [], sourceTexts: {}, extractions: [] };
    const rec = (r: ExtractionRecord) => out.extractions!.push(r);
    let fetchedAny = false;
    let lastError: unknown = null;

    for (const url of urls) {
      // ---- 1. fetch
      let text: string | null = null;
      let html: string | null = null;
      let pdf: Buffer | null = null;
      let hash: string;
      let lastExtractedHash: string | null = null;
      try {
        if (cfg.render) {
          const r = await renderPage(url, { sourceId: ctx.source.id, jobRunId: ctx.jobRunId });
          text = r.text + "\n" + r.links.filter((l) => l.text).map((l) => `${l.text} [${l.href}]`).join("\n");
          hash = r.hash;
          lastExtractedHash = r.lastExtractedHash;
        } else {
          const page = await politeFetch(url, { sourceId: ctx.source.id, jobRunId: ctx.jobRunId, force: ctx.force });
          hash = page.hash;
          lastExtractedHash = page.lastExtractedHash;
          if (page.bytes && /pdf/.test(page.contentType ?? "")) {
            pdf = page.bytes;
            text = await pdfToText(new Uint8Array(page.bytes));
          } else if (page.body) {
            html = page.body;
            text = htmlToText(page.body, url);
          }
        }
        fetchedAny = true;
      } catch (e) {
        lastError = e;
        out.warnings.push(`${url}: ${e instanceof Error ? e.message : String(e)}`);
        continue;
      }

      // ---- 2. change detection
      if (!ctx.force && lastExtractedHash && lastExtractedHash === hash) {
        out.unchangedUrls.push(url);
        rec({ url, method: "ai", status: "skipped", contentHash: hash, sourceExcerpt: text?.slice(0, 20_000) ?? null, error: "Unchanged since last extraction – AI not called." });
        continue;
      }

      // ---- 3. structured data
      if (html) {
        const structured = fromJsonLd(html, url, cfg.providerHint);
        if (structured.length) {
          out.courses.push(...structured);
          out.processed!.push({ url, hash });
          rec({ url, method: "structured", status: "ok", coursesFound: structured.length, sessionsFound: structured.reduce((a, c) => a + c.sessions.length, 0), contentHash: hash });
          continue;
        }
      }

      // ---- 4. AI extraction
      if (!aiAvailable()) {
        out.warnings.push(`${url}: changed, but AI extraction is not configured (ANTHROPIC_API_KEY) – not extracted.`);
        rec({ url, method: cfg.render ? "browser" : "ai", status: "skipped", contentHash: hash, sourceExcerpt: text?.slice(0, 20_000) ?? null, error: "Page fetched and change-tracked; AI extraction not configured (ANTHROPIC_API_KEY)." });
        continue;
      }
      if (ctx.aiBudget.remaining <= 0) {
        out.warnings.push(`${url}: AI extraction budget for this run exhausted – will retry next run.`);
        rec({ url, method: "ai", status: "skipped", contentHash: hash, sourceExcerpt: text?.slice(0, 20_000) ?? null, error: "Per-run AI budget exhausted" });
        continue;
      }
      if (!pdf && (!text || text.length < 80)) {
        out.warnings.push(`${url}: almost no text – likely a JavaScript-rendered page; set render: true on the source.`);
        rec({ url, method: "ai", status: "skipped", contentHash: hash, sourceExcerpt: text?.slice(0, 20_000) ?? null, error: "No server-rendered text" });
        continue;
      }
      ctx.aiBudget.remaining--;
      try {
        const r = await extractCoursesWithAI({ url, text: pdf ? undefined : text!.slice(0, 120_000), pdf: pdf ?? undefined, providerHint: cfg.providerHint, planningSeason: ctx.planningSeason });
        if (text) out.sourceTexts![url] = text;
        out.courses.push(...r.courses);
        out.processed!.push({ url, hash });
        rec({
          url,
          method: "ai",
          status: "ok",
          model: r.model,
          coursesFound: r.courses.length,
          sessionsFound: r.courses.reduce((a, c) => a + c.sessions.length, 0),
          inputTokens: r.usage.inputTokens,
          outputTokens: r.usage.outputTokens,
          costUsd: estimateCostUsd(r.model, r.usage.inputTokens, r.usage.outputTokens) ?? undefined,
          durationMs: r.durationMs,
          contentHash: hash,
          sourceExcerpt: text?.slice(0, 20_000) ?? null,
          rawOutput: r.raw,
        });
        if (r.notes) out.warnings.push(`${url}: AI note – ${r.notes}`);
      } catch (e) {
        const msg = describeAiError(e);
        out.warnings.push(`${url}: AI extraction failed – ${msg}`);
        rec({ url, method: "ai", status: "error", contentHash: hash, sourceExcerpt: text?.slice(0, 20_000) ?? null, error: msg });
      }
    }
    if (!fetchedAny && lastError) throw lastError;
    return out;
  },
};

/** Map schema.org Event / Course(Instance) JSON-LD to courses. Only published fields are mapped. */
export function fromJsonLd(html: string, url: string, providerHint?: string): ExtractedCourse[] {
  const items = jsonLdBlocks(html).filter((x): x is Record<string, unknown> => {
    if (!x || typeof x !== "object") return false;
    const t = (x as Record<string, unknown>)["@type"];
    const types = Array.isArray(t) ? t : [t];
    return types.some((y) => ["Event", "Course", "CourseInstance", "EducationEvent", "SportsEvent"].includes(String(y)));
  });
  return items.map((ev, i) => {
    const name = String(ev.name ?? "").trim();
    const start = typeof ev.startDate === "string" ? ev.startDate : null;
    const end = typeof ev.endDate === "string" ? ev.endDate : null;
    const offers = (Array.isArray(ev.offers) ? ev.offers[0] : ev.offers) as Record<string, unknown> | undefined;
    const location = (Array.isArray(ev.location) ? ev.location[0] : ev.location) as Record<string, unknown> | undefined;
    const organizer = (Array.isArray(ev.organizer) ? ev.organizer[0] : ev.organizer) as Record<string, unknown> | undefined;
    const s = emptySession(`${start ?? "nodate"}-${i}`);
    const ev_: ExtractedCourse["evidence"] = {};
    const cite = (path: string, v: unknown) => (ev_[path] = { snippet: `JSON-LD ${path}: ${String(v)}`, confidence: 1 });
    if (start && /^\d{4}-\d{2}-\d{2}/.test(start)) {
      s.startDate = start.slice(0, 10);
      cite("sessions.0.startDate", start);
      if (/T\d{2}:\d{2}/.test(start)) { s.startTime = start.slice(11, 16); cite("sessions.0.startTime", start); }
    }
    if (end && /^\d{4}-\d{2}-\d{2}/.test(end)) {
      s.endDate = end.slice(0, 10);
      cite("sessions.0.endDate", end);
      if (/T\d{2}:\d{2}/.test(end)) { s.endTime = end.slice(11, 16); cite("sessions.0.endTime", end); }
    }
    const price = offers?.price != null ? Number(offers.price) : null;
    if (price != null && Number.isFinite(price) && (offers?.priceCurrency ?? "ISK") === "ISK") {
      s.priceIsk = Math.round(price);
      cite("sessions.0.priceIsk", offers!.price);
    }
    const avail = String(offers?.availability ?? "");
    if (/SoldOut/i.test(avail)) { s.availability = "sold_out"; cite("sessions.0.availability", avail); }
    else if (/InStock|LimitedAvailability/i.test(avail)) { s.availability = /Limited/.test(avail) ? "limited" : "open"; cite("sessions.0.availability", avail); }
    else if (/PreOrder|PreSale/i.test(avail)) { s.availability = "not_yet_open"; cite("sessions.0.availability", avail); }
    const regUrl = typeof offers?.url === "string" ? offers.url : typeof ev.url === "string" ? ev.url : null;
    if (regUrl) cite("registrationUrl", regUrl);
    const venue = typeof location?.name === "string" ? location.name : null;
    if (venue) cite("venue", venue);
    const season = s.startDate ? Number(s.startDate.slice(0, 4)) : null;
    if (season) cite("season", start);
    return {
      externalKey: `${url}#ld${i}`,
      name: name || "Untitled",
      nameEn: null,
      providerName: (typeof organizer?.name === "string" && organizer.name) || providerHint || new URL(url).hostname,
      providerWebsite: null,
      description: typeof ev.description === "string" ? ev.description.slice(0, 1000) : null,
      category: guessCategory(`${name} ${ev.description ?? ""}`),
      municipality: null,
      venue,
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
      registrationUrl: regUrl ? new URL(regUrl, url).toString() : null,
      registrationUrlKind: regUrl ? "course" : null,
      sourceUrl: url,
      season,
      cancelled: /EventCancelled/i.test(String(ev.eventStatus ?? "")),
      sessions: [s],
      evidence: ev_,
      method: "structured",
    } satisfies ExtractedCourse;
  });
}
