import * as cheerio from "cheerio";

/**
 * Reduce an HTML page to readable text for change detection and AI extraction.
 * Links are kept inline as "text [absolute-url]" so registration URLs can be quoted as evidence;
 * table rows are kept as "cell | cell".
 */
export function htmlToText(html: string, baseUrl: string): string {
  const $ = cheerio.load(html);
  const title = $("head > title").first().text().replace(/\s+/g, " ").trim();
  $("script, style, noscript, svg, iframe, nav, header, footer, form, [aria-hidden=true]").remove();
  const root = $("main").length ? $("main").first() : $("body");

  root.find("a[href]").each((_, el) => {
    const a = $(el);
    const href = a.attr("href");
    if (!href || href.startsWith("#") || href.startsWith("javascript:")) return;
    try {
      const abs = new URL(href, baseUrl).toString();
      a.replaceWith(`${a.text().trim()} [${abs}]`);
    } catch {
      /* ignore malformed href */
    }
  });
  root.find("tr").each((_, el) => {
    const cells = $(el)
      .find("th,td")
      .map((__, c) => $(c).text().replace(/\s+/g, " ").trim())
      .get();
    $(el).replaceWith(`\n${cells.join(" | ")}\n`);
  });
  root.find("h1,h2,h3,h4,p,li,div,section,br,table").each((_, el) => {
    $(el).prepend("\n").append("\n");
  });
  const body = root
    .text()
    .split("\n")
    .map((l) => l.replace(/[ \t ]+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
  return title ? `${title}\n${body}` : body;
}

/** Schema.org JSON-LD blocks (Event / Course) – preferred over AI when present. JOB-4 */
export function jsonLdBlocks(html: string): unknown[] {
  const $ = cheerio.load(html);
  const out: unknown[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const parsed = JSON.parse($(el).text());
      if (Array.isArray(parsed)) out.push(...parsed);
      else if (parsed && typeof parsed === "object" && "@graph" in parsed) out.push(...(parsed["@graph"] as unknown[]));
      else out.push(parsed);
    } catch {
      /* invalid JSON-LD is ignored */
    }
  });
  return out;
}

/** Parse Icelandic-formatted integers: "16.173" → 16173, "1 909 kr." → 1909 */
export function parseIskAmount(s: string): number | null {
  const m = /(\d{1,3}(?:[.\s]\d{3})+|\d+)/.exec(s);
  if (!m) return null;
  return Number(m[1].replace(/[.\s]/g, ""));
}
