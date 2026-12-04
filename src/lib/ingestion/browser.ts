/**
 * Headless-browser rendering (Playwright/Chromium) for public, JavaScript-rendered pages.
 *
 * Rules (ING-2):
 *  - robots.txt is checked first, exactly as for plain HTTP fetches; disallowed pages are skipped.
 *  - No login, no cookies beyond the default session, no CAPTCHA solving, no stealth plugins,
 *    no user-agent spoofing: the bot identifies itself with the same User-Agent as the crawler.
 *  - Per-host rate limiting and a single shared browser instance.
 * Playwright is an optional dependency: if it is not installed, rendering reports "unavailable".
 */
import { config } from "@/lib/config";
import { parseRobots, isAllowed } from "./robots";
import { hashContent, normaliseForHash } from "./http";
import { getDb, schema } from "@/db";
import { acquireHost, markRateLimited } from "./hostLimits";
import { eq } from "drizzle-orm";

type Browser = import("playwright").Browser;
const g = globalThis as unknown as { __sumarplanBrowser?: Promise<Browser> };

export class BrowserUnavailableError extends Error {}

async function browser(): Promise<Browser> {
  if (!g.__sumarplanBrowser) {
    g.__sumarplanBrowser = (async () => {
      let pw: typeof import("playwright");
      try {
        pw = await import("playwright");
      } catch {
        throw new BrowserUnavailableError("Playwright is not installed (npm i -D playwright && npx playwright install chromium).");
      }
      return pw.chromium.launch({ headless: true });
    })();
    g.__sumarplanBrowser.catch(() => (g.__sumarplanBrowser = undefined));
  }
  return g.__sumarplanBrowser;
}

export async function closeBrowser() {
  const b = g.__sumarplanBrowser;
  g.__sumarplanBrowser = undefined;
  if (b) await (await b).close().catch(() => {});
}

async function robotsAllow(u: URL): Promise<boolean> {
  try {
    const r = await fetch(`${u.origin}/robots.txt`, { headers: { "user-agent": config.http.userAgent }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) return r.status < 500;
    return isAllowed(parseRobots(await r.text(), config.http.userAgent), u.pathname + u.search);
  } catch {
    return false;
  }
}

export type Rendered = { url: string; text: string; links: { text: string; href: string }[]; hash: string; lastExtractedHash: string | null };

export async function renderPage(url: string, ctx: { sourceId?: number | null; jobRunId?: number | null; waitFor?: string } = {}): Promise<Rendered> {
  const u = new URL(url);
  const db = await getDb();
  const started = Date.now();
  if (!(await robotsAllow(u))) {
    await db.insert(schema.fetchLogs).values({ url, sourceId: ctx.sourceId ?? null, jobRunId: ctx.jobRunId ?? null, outcome: "robots_blocked", error: "Disallowed by robots.txt (browser)", durationMs: 0 });
    throw new Error(`robots.txt disallows ${url}`);
  }
  await acquireHost(u.host);

  const b = await browser();
  const context = await b.newContext({ userAgent: config.http.userAgent, locale: "is-IS" });
  const page = await context.newPage();
  try {
    const res = await page.goto(url, { waitUntil: "networkidle", timeout: 45_000 });
    const status = res?.status() ?? 0;
    if (status === 429) {
      markRateLimited(u.host, Number(res?.headers()["retry-after"]) || null);
      throw new Error(`HTTP 429 from ${u.host} – pausing requests to this host`);
    }
    if (status >= 400) throw new Error(`HTTP ${status}`);
    if (ctx.waitFor) await page.waitForSelector(ctx.waitFor, { timeout: 15_000 }).catch(() => {});
    await page.waitForTimeout(1000);
    const text = (await page.evaluate(() => document.body.innerText)).replace(/\n{3,}/g, "\n\n").trim();
    const links = await page.evaluate(() =>
      [...document.querySelectorAll("a[href]")].map((a) => ({ text: (a as HTMLElement).innerText.trim(), href: (a as HTMLAnchorElement).href })),
    );
    const hash = hashContent(normaliseForHash(text));
    const [prev] = await db.select().from(schema.pageSnapshots).where(eq(schema.pageSnapshots.url, url));
    const snap = { sourceId: ctx.sourceId ?? null, url, contentHash: hash, contentType: "text/rendered", body: text.slice(0, 2_000_000), fetchedAt: new Date() };
    if (prev) await db.update(schema.pageSnapshots).set(snap).where(eq(schema.pageSnapshots.id, prev.id));
    else await db.insert(schema.pageSnapshots).values(snap);
    await db.insert(schema.fetchLogs).values({ url, sourceId: ctx.sourceId ?? null, jobRunId: ctx.jobRunId ?? null, outcome: prev?.contentHash === hash ? "unchanged" : "fetched", statusCode: res?.status() ?? null, durationMs: Date.now() - started });
    return { url, text, links, hash, lastExtractedHash: prev?.lastExtractedHash ?? null };
  } catch (e) {
    await db.insert(schema.fetchLogs).values({ url, sourceId: ctx.sourceId ?? null, jobRunId: ctx.jobRunId ?? null, outcome: "error", error: `browser: ${(e as Error).message}`.slice(0, 500), durationMs: Date.now() - started });
    throw e;
  } finally {
    await context.close();
  }
}
