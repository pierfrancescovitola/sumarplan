/**
 * Curated dataset adapter (manual extraction with verified quotes).
 *
 * - Facts are verified against the archived text snapshot of each page (data/snapshots), because
 *   historical pages change or disappear after the season. Missing snapshot → live page text.
 * - Every run also fetches the live page and reports how many curated quotes are still present.
 *   A changed page is flagged for review: it may now contain next season's information and can
 *   be sent to AI extraction.
 */
import type { SourceAdapter, AdapterOutcome } from "../types";
import { politeFetch } from "../http";
import { htmlToText } from "../html";
import { pdfToText } from "../pdf";
import { readSnapshot } from "../snapshots";
import { normaliseForMatch } from "@/lib/validation/checks";
import { curatedToExtracted, type CuratedPage } from "@/lib/curated/types";
import { CURATED_2026 } from "../../../../data/curated/summer-2026";

export const DATASETS: Record<string, CuratedPage[]> = { "summer-2026": CURATED_2026 };

export async function liveText(url: string, ctx: { sourceId: number | null; jobRunId: number | null; force?: boolean }): Promise<{ text: string; hash: string; changed: boolean }> {
  const page = await politeFetch(url, { sourceId: ctx.sourceId, jobRunId: ctx.jobRunId, force: ctx.force });
  const text = page.bytes && /pdf/.test(page.contentType ?? "") ? await pdfToText(new Uint8Array(page.bytes)) : htmlToText(page.body ?? "", url);
  return { text, hash: page.hash, changed: page.changed };
}

export const curatedAdapter: SourceAdapter = {
  key: "curated",
  async refresh(ctx): Promise<AdapterOutcome> {
    const name = String((ctx.source.config as { dataset?: string } | null)?.dataset ?? "summer-2026");
    const pages = DATASETS[name];
    if (!pages) throw new Error(`Unknown curated dataset "${name}"`);
    const out: AdapterOutcome = { courses: [], unchangedUrls: [], warnings: [], sourceTexts: {}, pageChecks: [] };
    for (const page of pages) {
      const snap = readSnapshot(page.url);
      const extracted = curatedToExtracted(page);
      let live: { text: string } | null = null;
      try {
        live = await liveText(page.url, { sourceId: ctx.source.id, jobRunId: ctx.jobRunId, force: true });
      } catch (e) {
        out.warnings.push(`${page.url}: live page not reachable (${(e as Error).message}); verified against archived snapshot only.`);
      }
      const evidenceText = snap?.text ?? live?.text;
      if (!evidenceText) {
        out.warnings.push(`${page.url}: no snapshot and no live page – skipped.`);
        continue;
      }
      out.sourceTexts![page.url] = evidenceText;
      out.courses.push(...extracted);
      if (live) {
        const quotes = [...new Set(extracted.flatMap((c) => Object.values(c.evidence).map((e) => e.snippet)))];
        const hay = normaliseForMatch(live.text);
        const present = quotes.filter((q) => hay.includes(normaliseForMatch(q))).length;
        out.pageChecks!.push({ url: page.url, quotes: quotes.length, stillPresent: present, snapshotDate: snap?.fetchedAt ?? null });
        ctx.log(`${page.url}: ${present}/${quotes.length} curated quotes still on the live page`);
      }
    }
    return out;
  },
};
