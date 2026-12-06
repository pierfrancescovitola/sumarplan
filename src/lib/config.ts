/**
 * Central, server-side configuration. Never import this from a client component:
 * it reads secrets (ANTHROPIC_API_KEY, CRON_SECRET, ADMIN_PASSWORD). TECH-2
 * (We don't use the `server-only` package because this module is also loaded by the
 * standalone worker and by tests. No secret is ever prefixed with NEXT_PUBLIC_.)
 */

function int(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : fallback;
}

export const config = {
  /** The summer we are planning for. Courses from earlier seasons are "historical". ACC-12/13 */
  planningSeason: int("PLANNING_SEASON", 2027),
  /** Past summer offered as a historical demonstration with real (archived) course data. */
  demoSeason: int("DEMO_SEASON", 2026),
  timezone: "Atlantic/Reykjavik",

  databaseUrl: process.env.DATABASE_URL || null,
  pgliteDir: process.env.PGLITE_DIR || ".data/pglite",

  ai: {
    apiKeyConfigured: Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN),
    model: process.env.AI_MODEL || "claude-opus-5-5",
    /** Hard cap on AI extraction calls per job run, to bound cost. */
    maxExtractionsPerRun: int("AI_MAX_EXTRACTIONS_PER_RUN", 25),
  },

  /**
   * AI Planning Assistant (chat). Uses OpenAI, server-side only: the SDK reads OPENAI_API_KEY from
   * the environment. Only the key's presence is exposed here, never its value.
   */
  openai: {
    apiKeyConfigured: Boolean(process.env.OPENAI_API_KEY),
    /** Model id; verified against the key's model list by `npm run openai:check`. */
    model: process.env.OPENAI_MODEL || null,
    /** Optional, for keys issued through a proxy/gateway. */
    baseUrl: process.env.OPENAI_BASE_URL || null,
    /** Cap on tool-call rounds per chat turn, to bound cost and latency. */
    maxToolRounds: int("OPENAI_MAX_TOOL_ROUNDS", 6),
  },

  http: {
    userAgent:
      process.env.CRAWLER_USER_AGENT ||
      "SumarplanBot/0.1 (+university research prototype; respects robots.txt)",
    timeoutMs: int("CRAWLER_TIMEOUT_MS", 20_000),
    /** Minimum delay between two requests to the same host. JOB-5 */
    perHostDelayMs: int("CRAWLER_PER_HOST_DELAY_MS", 3_000),
    /** Slower pace for specific hosts, e.g. "www.abler.io=15000,example.is=5000". Abler returned HTTP 429 at 3 s. */
    hostDelays: Object.fromEntries(
      (process.env.CRAWLER_HOST_DELAYS ?? "www.abler.io=15000")
        .split(",")
        .map((x) => x.split("=").map((y) => y.trim()))
        .filter(([h, ms]) => h && Number(ms) > 0)
        .map(([h, ms]) => [h, Number(ms)]),
    ) as Record<string, number>,
    /** After HTTP 429 from a host, skip it for this long (or Retry-After, if longer). */
    rateLimitCooldownMs: int("CRAWLER_429_COOLDOWN_MS", 30 * 60_000),
    maxRetries: int("CRAWLER_MAX_RETRIES", 3),
  },

  freshness: {
    /** A verified listing older than this is shown as stale. ACC-9 */
    staleAfterHours: int("STALE_AFTER_HOURS", 72),
  },

  jobs: {
    /** Run the scheduler inside the Next.js server process (local PGlite demo). JOB-2 */
    runInProcess: process.env.RUN_JOBS_IN_PROCESS === "true",
    cronSecret: process.env.CRON_SECRET || null,
  },

  adminPassword: process.env.ADMIN_PASSWORD || null,
} as const;

/** Default job schedules (cron, Iceland time = UTC all year). JOB-1 – overridable via env and the admin UI. */
export const defaultJobSchedules = [
  {
    key: "refresh_known",
    name: "Refresh known course information",
    cron: process.env.JOB_CRON_REFRESH_KNOWN || "0 2 * * *",
    description: "Re-fetch every known provider page, skip unchanged pages, extract new or changed sessions (structured / browser / AI) and validate them.",
  },
  {
    key: "check_availability",
    name: "Check registration availability",
    cron: process.env.JOB_CRON_CHECK_AVAILABILITY || "0 */4 * * *",
    description:
      "Render publicly accessible registration pages (Abler) of upcoming sessions and record explicitly stated availability; mark stale listings.",
  },
  {
    key: "registration_window",
    name: "Registration-opening watch",
    cron: process.env.JOB_CRON_REGISTRATION_WINDOW || "*/15 * * * *",
    description:
      "Around registration opening times: send reminders and run intensive availability checks where permitted.",
  },
  {
    key: "discover_sources",
    name: "Discover new providers and activities",
    cron: process.env.JOB_CRON_DISCOVER || "0 3 * * 1",
    description: "Weekly discovery via public sitemaps and (if configured) AI-assisted web search.",
  },
  {
    key: "gap_reminders",
    name: "Uncovered-week reminders",
    cron: process.env.JOB_CRON_GAP_REMINDERS || "0 9 * * 1",
    description: "Notify parents about summer weeks that still have no childcare or activity.",
  },
] as const;

export type JobKey = (typeof defaultJobSchedules)[number]["key"] | "verify_course";
