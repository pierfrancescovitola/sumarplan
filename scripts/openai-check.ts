/**
 * `npm run openai:check` – verifica la configurazione OpenAI dell'assistente.
 *
 *   (nessun flag)  controlla SOLO che OPENAI_API_KEY sia impostata. Nessuna chiamata di rete.
 *   --models       chiama GET /models e stampa gli id dei modelli disponibili per la chiave,
 *                  segnalando se OPENAI_MODEL è tra questi.
 *
 * Il valore della chiave non viene mai letto, stampato o registrato: si controlla solo la presenza.
 */
import { config as loadEnv } from "dotenv";

loadEnv({ path: [".env.local", ".env"], quiet: true });

async function main() {
  const configured = Boolean(process.env.OPENAI_API_KEY);
  console.log(`OPENAI_API_KEY configured: ${configured ? "yes" : "no"}`);
  console.log(`OPENAI_MODEL: ${process.env.OPENAI_MODEL || "(not set)"}`);
  console.log(`OPENAI_BASE_URL: ${process.env.OPENAI_BASE_URL ? "set" : "(default)"}`);
  if (!configured) {
    console.log("Add OPENAI_API_KEY to .env.local (git-ignored) and run again.");
    process.exit(2);
  }
  if (!process.argv.includes("--models")) return;

  const { default: OpenAI } = await import("openai");
  const client = new OpenAI({ baseURL: process.env.OPENAI_BASE_URL || undefined, maxRetries: 1 });
  try {
    const ids: string[] = [];
    for await (const m of client.models.list()) ids.push(m.id);
    ids.sort();
    console.log(`\n${ids.length} models available to this key:`);
    for (const id of ids) console.log(`  ${id}`);
    const wanted = process.env.OPENAI_MODEL;
    if (wanted) console.log(`\nOPENAI_MODEL "${wanted}" ${ids.includes(wanted) ? "IS" : "is NOT"} in the list.`);
  } catch (e) {
    // Solo stato e tipo dell'errore: il messaggio dell'API potrebbe contenere parte della chiave.
    const status = e instanceof OpenAI.APIError ? e.status : undefined;
    console.error(`Model list request failed${status ? ` (HTTP ${status})` : ""}: ${e instanceof Error ? e.constructor.name : "error"}`);
    process.exit(1);
  }
}

main();
