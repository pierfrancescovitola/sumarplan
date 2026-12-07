/**
 * Server-only OpenAI client for the Planning Assistant. The key comes from openaiEnv() and is passed
 * only to the SDK; it never reaches the browser, logs or error messages.
 */
import OpenAI from "openai";
import { openaiEnv } from "./openaiEnv";

let client: OpenAI | null = null;

export class AssistantNotConfiguredError extends Error {
  constructor() {
    super("The AI assistant is not configured on the server (OPENAI_API_KEY / OPENAI_MODEL).");
  }
}

/** The Columbia gateway answers some errors with HTTP 200 and an HTML body instead of JSON. */
export class GatewayResponseError extends Error {}

export function assistantModel(): string | null {
  return openaiEnv().model;
}

export function assistantAvailable(): boolean {
  const env = openaiEnv();
  return Boolean(env.apiKey && env.model);
}

export function getOpenAI(): OpenAI {
  const env = openaiEnv();
  if (!env.apiKey || !env.model) throw new AssistantNotConfiguredError();
  client ??= new OpenAI({ apiKey: env.apiKey, baseURL: env.baseUrl ?? undefined, maxRetries: 2, timeout: 60_000 });
  return client;
}

/** Chiamata chat con controllo della forma della risposta (vedi GatewayResponseError). */
export async function createChatCompletion(
  params: Omit<OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming, "model">,
): Promise<OpenAI.Chat.Completions.ChatCompletion> {
  const res: unknown = await getOpenAI().chat.completions.create({ ...params, model: assistantModel()!, stream: false });
  if (!res || typeof res !== "object" || !Array.isArray((res as { choices?: unknown }).choices)) {
    const text = typeof res === "string" ? res.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) : "unexpected response";
    throw new GatewayResponseError(`The AI service returned: ${text || "an empty response"}`);
  }
  return res as OpenAI.Chat.Completions.ChatCompletion;
}

/** Messaggio d'errore sicuro da mostrare al genitore (mai contenuti della chiave). */
export function describeAssistantError(e: unknown): string {
  if (e instanceof AssistantNotConfiguredError || e instanceof GatewayResponseError) return e.message;
  if (e instanceof OpenAI.AuthenticationError) return "The AI service rejected the server's credentials.";
  if (e instanceof OpenAI.RateLimitError) return "The AI service is busy (rate limit). Please try again in a minute.";
  if (e instanceof OpenAI.APIConnectionTimeoutError) return "The AI service took too long to answer. Please try again.";
  if (e instanceof OpenAI.APIConnectionError) return "Could not reach the AI service.";
  if (e instanceof OpenAI.APIError) return `The AI service returned an error (HTTP ${e.status ?? "?"}).`;
  return "Something went wrong while talking to the AI service.";
}
