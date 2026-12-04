/**
 * Estimated API cost per model (USD per million tokens, standard first-party pricing as of
 * 2026-11). Used only for the cost estimate shown in the admin dashboard and evaluation report.
 */
const PRICES: Record<string, { input: number; output: number }> = {
  "claude-opus-5-5": { input: 4, output: 20 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-fable-5-2": { input: 8, output: 40 },
};

export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number | null {
  const key = Object.keys(PRICES).find((k) => model.startsWith(k));
  if (!key) return null;
  const p = PRICES[key];
  return Math.round(((inputTokens * p.input + outputTokens * p.output) / 1_000_000) * 10000) / 10000;
}
