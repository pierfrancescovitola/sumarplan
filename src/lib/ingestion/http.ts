/**
 * Polite HTTP layer for all source fetching. JOB-5
 *  - robots.txt respected (cached per host for 24 h)
 *  - per-host rate limiting
 *  - retries with exponential backoff + jitter on network errors, 429 and 5xx
 *  - conditional requests (ETag / Last-Modified) and content-hash change detection (JOB-3)
 *  - every attempt logged to fetch_logs
 */
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { config } from "@/lib/config";
import { getDb, schema } from "@/db";
import { parseRobots, isAllowed } from "./robots";
import { acquireHost, markRateLimited, HostCooldownError } from "./hostLimits";

export class RobotsBlockedError extends Error {}
export class FetchFailedError extends Error {
  constructor(message: string, public statusCode: number | null) {
    super(message);
  }
}

const robotsCache = new Map<string, { rules: ReturnType<typeof parseRobots>; at: number }>();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function rateLimit(host: string) {
  await acquireHost(host);
}

async function robotsAllows(u: URL): Promise<boolean> {
  const host = u.host;
  let entry = robotsCache.get(host);
  if (!entry || Date.now() - entry.at > 24 * 3600_000) {
    let rules: ReturnType<typeof parseRobots> = [];
    try {
      await rateLimit(host);
      const res = await fetch(`${u.protocol}//${host}/robots.txt`, {
        headers: { "user-agent": config.http.userAgent },
        signal: AbortSignal.timeout(config.http.timeoutMs),
      });
      if (res.ok) rules = parseRobots(await res.text(), config.http.userAgent);
      // 4xx → no robots.txt → allowed; 5xx → treat as temporarily disallowed (RFC 9309)
      else if (res.status >= 500) rules = [{ allow: false, pattern: "/" }];
    } catch {
      rules = [{ allow: false, pattern: "/" }];
    }
    entry = { rules, at: Date.now() };
    robotsCache.set(host, entry);
  }
  return isAllowed(entry.rules, u.pathname + u.search);
}

/** Normalise text before hashing so cosmetic changes (whitespace, cache-busters) don't trigger re-extraction. */
export function normaliseForHash(body: string): string {
  return body
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\b(nonce|csrf[-_]?token|__RequestVerificationToken)="[^"]*"/gi, "")
    .replace(/>\s+</g, "><")
    .replace(/\s+/g, " ")
    .trim();
}

export function hashContent(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}

export type FetchResult = {
  url: string;
  status: "fetched" | "not_modified";
  statusCode: number;
  contentType: string | null;
  body: string | null; // text body (null for binary)
  bytes: Buffer | null; // binary body, e.g. PDF
  hash: string;
  /** False when the normalised content hash equals the last stored snapshot. */
  changed: boolean;
  /** Hash of the content that was last successfully extracted (for skip decisions). */
  lastExtractedHash: string | null;
};

export async function politeFetch(
  url: string,
  ctx: { sourceId?: number | null; jobRunId?: number | null; force?: boolean } = {},
): Promise<FetchResult> {
  const db = await getDb();
  const u = new URL(url);
  const started = Date.now();
  const log = async (row: Partial<typeof schema.fetchLogs.$inferInsert>) => {
    await db.insert(schema.fetchLogs).values({
      url,
      sourceId: ctx.sourceId ?? null,
      jobRunId: ctx.jobRunId ?? null,
      durationMs: Date.now() - started,
      outcome: "error",
      ...row,
    });
  };

  if (!(await robotsAllows(u))) {
    await log({ outcome: "robots_blocked", error: "Disallowed by robots.txt" });
    throw new RobotsBlockedError(`robots.txt disallows ${url}`);
  }

  const [prev] = await db.select().from(schema.pageSnapshots).where(eq(schema.pageSnapshots.url, url)).limit(1);
  const headers: Record<string, string> = {
    "user-agent": config.http.userAgent,
    "accept-language": "is,en;q=0.8",
  };
  if (prev && !ctx.force) {
    if (prev.etag) headers["if-none-match"] = prev.etag;
    if (prev.lastModified) headers["if-modified-since"] = prev.lastModified;
  }

  let attempt = 0;
  let lastError: unknown = null;
  let lastStatus: number | null = null;
  while (attempt <= config.http.maxRetries) {
    attempt++;
    await rateLimit(u.host);
    try {
      const res = await fetch(url, { headers, redirect: "follow", signal: AbortSignal.timeout(config.http.timeoutMs) });
      lastStatus = res.status;
      if (res.status === 304 && prev) {
        await log({ outcome: "not_modified", statusCode: 304, attempts: attempt });
        return {
          url,
          status: "not_modified",
          statusCode: 304,
          contentType: prev.contentType,
          body: prev.body,
          bytes: null,
          hash: prev.contentHash,
          changed: false,
          lastExtractedHash: prev.lastExtractedHash,
        };
      }
      if (res.status === 429) {
        // The site asked us to slow down: stop contacting this host for a while instead of retrying.
        markRateLimited(u.host, Number(res.headers.get("retry-after")) || null);
        await log({ outcome: "error", statusCode: 429, attempts: attempt, error: "HTTP 429 – host cooling down" });
        throw new FetchFailedError(`HTTP 429 from ${u.host} – pausing requests to this host`, 429);
      }
      if (res.status >= 500) {
        lastError = new FetchFailedError(`HTTP ${res.status}`, res.status);
        const retryAfter = Number(res.headers.get("retry-after"));
        await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 60) * 1000 : backoff(attempt));
        continue;
      }
      if (!res.ok) {
        await log({ outcome: "error", statusCode: res.status, attempts: attempt, error: `HTTP ${res.status}` });
        throw new FetchFailedError(`HTTP ${res.status} for ${url}`, res.status);
      }
      const contentType = res.headers.get("content-type");
      const isText = !contentType || /text|html|json|xml/.test(contentType);
      const buf = Buffer.from(await res.arrayBuffer());
      const body = isText ? buf.toString("utf8") : null;
      const hash = hashContent(body ? normaliseForHash(body) : buf.toString("base64"));
      const changed = !prev || prev.contentHash !== hash;
      const now = new Date();
      const snapshot = {
        sourceId: ctx.sourceId ?? null,
        url,
        contentHash: hash,
        contentType,
        etag: res.headers.get("etag"),
        lastModified: res.headers.get("last-modified"),
        body: body ? body.slice(0, 2_000_000) : null,
        fetchedAt: now,
      };
      if (prev) await db.update(schema.pageSnapshots).set(snapshot).where(eq(schema.pageSnapshots.id, prev.id));
      else await db.insert(schema.pageSnapshots).values(snapshot);
      await log({ outcome: changed ? "fetched" : "unchanged", statusCode: res.status, attempts: attempt });
      return {
        url,
        status: "fetched",
        statusCode: res.status,
        contentType,
        body,
        bytes: isText ? null : buf,
        hash,
        changed,
        lastExtractedHash: prev?.lastExtractedHash ?? null,
      };
    } catch (e) {
      if (e instanceof HostCooldownError) throw e;
      if (e instanceof FetchFailedError && e.statusCode && e.statusCode < 500) throw e;
      lastError = e;
      if (attempt <= config.http.maxRetries) await sleep(backoff(attempt));
    }
  }
  const message = lastError instanceof Error ? lastError.message : String(lastError);
  await log({ outcome: "error", statusCode: lastStatus, attempts: attempt, error: message });
  throw new FetchFailedError(`Failed after ${attempt} attempts: ${message}`, lastStatus);
}

function backoff(attempt: number): number {
  return Math.min(30_000, 1000 * 2 ** (attempt - 1)) + Math.floor(Math.random() * 500);
}

/** Record that content with this hash has been extracted successfully (so unchanged pages skip AI). */
export async function markExtracted(url: string, hash: string) {
  const db = await getDb();
  await db.update(schema.pageSnapshots).set({ lastExtractedHash: hash }).where(eq(schema.pageSnapshots.url, url));
}
