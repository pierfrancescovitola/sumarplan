/**
 * `npm run openai:check` – verifica la configurazione OpenAI dell'assistente.
 *
 *   (nessun flag)  controlla SOLO che la chiave sia impostata. Nessuna chiamata di rete.
 *   --models       chiama GET /models e stampa gli id dei modelli disponibili per la chiave,
 *                  segnalando se OPENAI_MODEL è tra questi.
 *
 * Il valore della chiave non viene mai stampato o registrato: si controlla solo la presenza.
 * La chiave in .env.local ha la precedenza su quella dell'ambiente di sistema (vedi openaiEnv.ts).
 */
import OpenAI from "openai";
import { openaiEnv } from "@/lib/ai/openaiEnv";

async function main() {
  const env = openaiEnv();
  console.log(`OpenAI key configured: ${env.apiKey ? "yes" : "no"}`);
  console.log(`OPENAI_MODEL: ${env.model ?? "(not set)"}`);
  console.log(`OPENAI_BASE_URL: ${env.baseUrl ? "set" : "(default)"}`);
  if (!env.apiKey) {
    console.log("Add OPENAI_API_KEY to .env.local (git-ignored) and run again.");
    process.exit(2);
  }
  const client = new OpenAI({ apiKey: env.apiKey, baseURL: env.baseUrl ?? undefined, maxRetries: 1 });

  if (process.argv.includes("--ping")) {
    // Il gateway Columbia non elenca i modelli su /models: si verifica il modello con una chiamata minima.
    if (!env.model) {
      console.log("Set OPENAI_MODEL first.");
      process.exit(2);
    }
    const res: unknown = await client.chat.completions.create({ model: env.model, messages: [{ role: "user", content: "Reply with: ok" }], max_completion_tokens: 5 }).catch((e) => e);
    const ok = !!res && typeof res === "object" && Array.isArray((res as { choices?: unknown }).choices);
    const detail = ok ? `model ${(res as { model: string }).model}` : res instanceof OpenAI.APIError ? `HTTP ${res.status}` : typeof res === "string" ? res.replace(/<[^>]*>/g, " ").trim().slice(0, 80) : "unexpected response";
    console.log(`Ping ${env.model}: ${ok ? "OK" : "FAILED"} (${detail})`);
    process.exit(ok ? 0 : 1);
  }
  if (!process.argv.includes("--models")) return;

  try {
    const ids: string[] = [];
    for await (const m of client.models.list()) ids.push(m.id);
    ids.sort();
    console.log(`\n${ids.length} models available to this key:`);
    for (const id of ids) console.log(`  ${id}`);
    if (env.model) console.log(`\nOPENAI_MODEL "${env.model}" ${ids.includes(env.model) ? "IS" : "is NOT"} in the list.`);
  } catch (e) {
    // Solo stato e tipo dell'errore: il messaggio dell'API può contenere un frammento della chiave.
    const status = e instanceof OpenAI.APIError ? e.status : undefined;
    console.error(`Model list request failed${status ? ` (HTTP ${status})` : ""}: ${e instanceof Error ? e.constructor.name : "error"}`);
    process.exit(1);
  }
}

main();
