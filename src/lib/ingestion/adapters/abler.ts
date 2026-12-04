/**
 * Abler (abler.io) – registration platform used by most Icelandic clubs.
 *
 * Verified 2026-11-24 (ING-1):
 *  - No public/partner API documented. robots.txt allows /shop/ and publishes a sitemap.
 *  - Shop and product pages are client-side rendered. With a headless browser (Playwright) the
 *    rendered product page shows e.g. "19. nóv. 2026 - 31. jan. 2027", "Skráning lokar: 01. feb. 2027"
 *    and the price. Products from past seasons render empty (summer 2026 courses are no longer listed).
 *
 * Responsibilities here:
 *  - discover(): walk club sitemaps (rotating cursor) → candidate sources for admin review.
 *  - availability: render a session's Abler product page and read *explicit* status phrases only.
 *    Course details themselves are collected by the generic provider-pages adapter with
 *    `render: true` (browser + AI), so adding a club = adding its shop URL to config.
 */
import type { SourceAdapter, AdapterOutcome } from "../types";
import { politeFetch } from "../http";
import { renderPage } from "../browser";
import { getDb, schema } from "@/db";
import { eq } from "drizzle-orm";
import type { Availability } from "@/lib/domain/status";

const SHOP_SITEMAP = "https://www.abler.io/shop/sitemap.xml";
const PER_RUN = 8;

export function parseSitemapLocs(xml: string): string[] {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
}

export function shopFromProductUrl(u: string): { shopUrl: string; slug: string } | null {
  const m = /^https:\/\/www\.abler\.io\/shop\/([^/?#]+)\//.exec(u);
  return m ? { shopUrl: `https://www.abler.io/shop/${m[1]}`, slug: m[1] } : null;
}

export function isAblerProductUrl(u: string | null | undefined): boolean {
  return !!u && /^https:\/\/www\.abler\.io\/shop\/[^/]+\/.+\/product\//.test(u);
}

/**
 * Availability from rendered product text. Only explicit statements count (AV-2); anything else
 * is "unknown". The phrases are Icelandic UI strings; returns the matched quote as evidence.
 */
export function parseAblerAvailability(text: string, now = new Date()): { availability: Availability; quote: string | null; capacity: number | null } {
  const t = text.replace(/\s+/g, " ");
  const tests: [RegExp, Availability][] = [
    [/\b(Uppselt|Fullbókað|Fullt)\b/i, "sold_out"],
    [/\b(Biðlisti|Skrá á biðlista)\b/i, "waitlist"],
    [/\b(Námskeiði aflýst|Aflýst)\b/i, "cancelled"],
    [/(\d+)\s+(laus pláss|pláss laus|sæti laus)/i, "limited"],
    [/Skráning hefst:?\s*\d{1,2}\.\s*\S+\s*\d{4}/i, "not_yet_open"],
  ];
  for (const [re, a] of tests) {
    const m = re.exec(t);
    if (m) return { availability: a, quote: m[0], capacity: a === "limited" ? Number(m[1]) : a === "sold_out" ? 0 : null };
  }
  const closes = /Skráning lokar:?\s*(\d{1,2})\.\s*([a-zúáéíóþæö]+)\.?\s*(\d{4})/i.exec(t);
  if (closes) {
    const months: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, maí: 4, jún: 5, júl: 6, ágú: 7, sep: 8, okt: 9, nóv: 10, des: 11 };
    const mi = months[closes[2].toLowerCase().slice(0, 3)];
    if (mi != null) {
      const deadline = new Date(Date.UTC(Number(closes[3]), mi, Number(closes[1]), 23, 59));
      if (deadline < now) return { availability: "closed", quote: closes[0], capacity: null };
      if (/Halda áfram í skráningu/i.test(t)) return { availability: "open", quote: `${closes[0]} … Halda áfram í skráningu`, capacity: null };
    }
  }
  return { availability: "unknown", quote: null, capacity: null };
}

export async function checkAblerProduct(url: string, ctx: { sourceId?: number | null; jobRunId?: number | null }) {
  const r = await renderPage(url, ctx);
  if (r.text.length < 200 || !/Skráning|kr|Frítt/i.test(r.text)) return { availability: "unknown" as Availability, quote: null, capacity: null, note: "Product page rendered without course details (expired or removed)." };
  return { ...parseAblerAvailability(r.text), note: null };
}

export const ablerAdapter: SourceAdapter = {
  key: "abler",
  async refresh(): Promise<AdapterOutcome> {
    return {
      courses: [],
      unchangedUrls: [],
      warnings: ["Course details from Abler are collected by the browser + AI provider-pages source; this source handles discovery and availability."],
    };
  },

  async discover(ctx): Promise<AdapterOutcome> {
    const index = await politeFetch(SHOP_SITEMAP, { sourceId: ctx.source.id, jobRunId: ctx.jobRunId, force: true });
    if (!index.body) throw new Error("Abler shop sitemap returned no XML.");
    const children = parseSitemapLocs(index.body);
    const cfg = (ctx.source.config ?? {}) as { cursor?: number };
    const start = (cfg.cursor ?? 0) % Math.max(1, children.length);
    const batch = children.slice(start, start + PER_RUN);
    const shops = new Map<string, string>();
    const warnings: string[] = [];
    for (const child of batch) {
      try {
        const sm = await politeFetch(child, { sourceId: ctx.source.id, jobRunId: ctx.jobRunId, force: true });
        for (const loc of parseSitemapLocs(sm.body ?? "")) {
          const shop = shopFromProductUrl(loc);
          if (shop) shops.set(shop.shopUrl, shop.slug);
        }
      } catch (e) {
        warnings.push(`${child}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    const db = await getDb();
    await db
      .update(schema.sources)
      .set({ config: { ...(ctx.source.config ?? {}), cursor: start + batch.length >= children.length ? 0 : start + batch.length } })
      .where(eq(schema.sources.id, ctx.source.id));
    ctx.log(`Scanned ${batch.length} of ${children.length} club sitemaps; found ${shops.size} shop(s).`);
    return {
      courses: [],
      unchangedUrls: [],
      warnings,
      discovered: [...shops].map(([url, slug]) => ({ url, title: `Abler shop "${slug}" (country not yet checked)`, via: "abler sitemap" })),
    };
  },
};
