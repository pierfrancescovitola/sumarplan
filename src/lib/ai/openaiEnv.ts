/**
 * Server-only resolution of the OpenAI settings for the Planning Assistant.
 *
 * Next.js and dotenv never override a variable already set in the OS environment, so a machine-wide
 * OPENAI_API_KEY would silently win over the project's key. Here the project's .env.local is read
 * explicitly and takes precedence; the OS environment is the fallback (e.g. on a hosted deployment).
 *
 * The key value is only handed to the SDK. It is never logged, returned to a client or stored.
 */
import fs from "node:fs";
import path from "node:path";
import { parse } from "dotenv";

type OpenAIEnv = { apiKey: string | null; model: string | null; baseUrl: string | null };

let cached: OpenAIEnv | null = null;

function readEnvLocal(): Record<string, string> {
  try {
    return parse(fs.readFileSync(path.join(/*turbopackIgnore: true*/ process.cwd(), ".env.local")));
  } catch {
    return {};
  }
}

export function openaiEnv(): OpenAIEnv {
  if (cached) return cached;
  const file = readEnvLocal();
  const pick = (k: string) => (file[k] || process.env[k] || "").trim() || null;
  cached = { apiKey: pick("OPENAI_API_KEY"), model: pick("OPENAI_MODEL"), baseUrl: pick("OPENAI_BASE_URL") };
  return cached;
}

export function openaiConfigured(): boolean {
  return Boolean(openaiEnv().apiKey);
}
