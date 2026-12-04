import type { ExtractedCourse } from "@/lib/validation/schema";
import type { schema } from "@/db";

export type SourceRow = typeof schema.sources.$inferSelect;

export type ExtractionRecord = {
  url: string;
  method: "structured" | "ai" | "manual" | "browser";
  status: "ok" | "error" | "skipped";
  model?: string | null;
  coursesFound?: number;
  sessionsFound?: number;
  inputTokens?: number;
  outputTokens?: number;
  costUsd?: number;
  durationMs?: number;
  contentHash?: string | null;
  sourceExcerpt?: string | null;
  rawOutput?: unknown;
  error?: string | null;
};

export type AdapterContext = {
  source: SourceRow;
  jobRunId: number | null;
  planningSeason: number;
  /** Force re-extraction even when content is unchanged (on-demand verification). */
  force: boolean;
  /** Remaining AI extraction budget for this run; adapters must decrement it. */
  aiBudget: { remaining: number };
  log: (msg: string) => void;
};

export type AdapterOutcome = {
  /** Courses extracted from pages that changed (or all, when forced). */
  courses: ExtractedCourse[];
  /** URLs fetched whose content had not changed – existing data is re-confirmed, not re-extracted. */
  unchangedUrls: string[];
  /** Candidate new sources found (discovery). */
  discovered?: { url: string; title: string; via: string }[];
  /** Pages whose content was extracted; marked as processed only after the results are persisted. */
  processed?: { url: string; hash: string }[];
  /** Normalised text of AI-extracted pages, keyed by URL, used to verify quoted evidence. ACC-1 */
  sourceTexts?: Record<string, string>;
  /** One record per page that went through extraction (structured, AI, manual or browser). */
  extractions?: ExtractionRecord[];
  /** Curated datasets: how many curated quotes are still present on the live page. */
  pageChecks?: { url: string; quotes: number; stillPresent: number; snapshotDate: string | null }[];
  /** Non-fatal problems to show in the admin dashboard. */
  warnings: string[];
};

export interface SourceAdapter {
  key: string;
  /** Fetch, detect changes and extract. Throws on fatal failure (source unreachable). */
  refresh(ctx: AdapterContext): Promise<AdapterOutcome>;
  /** Weekly discovery of new providers/activities. Optional. */
  discover?(ctx: AdapterContext): Promise<AdapterOutcome>;
  /** Check availability only. Optional – only for sources that publish availability. */
  checkAvailability?(ctx: AdapterContext, sessionExternalKeys: string[]): Promise<AdapterOutcome>;
}
