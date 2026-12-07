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
  if (!process.argv.includes("--models")) return;

  const client = new OpenAI({ apiKey: env.apiKey, baseURL: env.baseUrl ?? undefined, maxRetries: 1 });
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
