/**
 * Server-only Anthropic client. The API key is read from the environment by the SDK and is never
 * sent to the browser. TECH-2
 */
import Anthropic from "@anthropic-ai/sdk";
import { config } from "@/lib/config";

let client: Anthropic | null = null;

export function aiAvailable(): boolean {
  return config.ai.apiKeyConfigured;
}

export function getAnthropic(): Anthropic {
  if (!aiAvailable()) throw new AiNotConfiguredError();
  client ??= new Anthropic({ maxRetries: 3, timeout: 5 * 60_000 });
  return client;
}

export class AiNotConfiguredError extends Error {
  constructor() {
    super("AI is not configured: set ANTHROPIC_API_KEY on the server.");
  }
}

/** Server-side refusal fallback: if the primary model declines, the API retries on a fallback model. */
export function fallbackOptions(): { betas: Anthropic.Beta.AnthropicBeta[]; fallbacks: "default" } {
  return { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" };
}

export function describeAiError(e: unknown): string {
  if (e instanceof AiNotConfiguredError) return e.message;
  if (e instanceof Anthropic.AuthenticationError) return "AI authentication failed (check ANTHROPIC_API_KEY).";
  if (e instanceof Anthropic.RateLimitError) return "AI rate limit reached – will retry on the next run.";
  if (e instanceof Anthropic.BadRequestError) return `AI request rejected: ${e.message}`;
  if (e instanceof Anthropic.APIConnectionError) return "Could not reach the AI service.";
  if (e instanceof Anthropic.APIError) return `AI service error ${e.status}: ${e.message}`;
  return e instanceof Error ? e.message : String(e);
}
