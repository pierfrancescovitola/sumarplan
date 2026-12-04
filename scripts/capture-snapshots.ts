/**
 * `npm run snapshots` – (re)capture text snapshots of every page used by the curated 2026 dataset.
 * Respects robots.txt. Existing snapshots are only replaced with --force (they are the evaluation
 * ground-truth inputs; replacing them can invalidate curated quotes).
 */
import "dotenv/config";
import fs from "node:fs";
import { htmlToText } from "@/lib/ingestion/html";
import { pdfToText } from "@/lib/ingestion/pdf";
import { parseRobots, isAllowed } from "@/lib/ingestion/robots";
import { snapshotFile, writeSnapshot } from "@/lib/ingestion/snapshots";
import { config } from "@/lib/config";
import { CURATED_2026 } from "../data/curated/summer-2026";

async function main() {
  const force = process.argv.includes("--force");
  const urls = [...new Set(CURATED_2026.map((p) => p.url))];
  for (const url of urls) {
    if (!force && fs.existsSync(snapshotFile(url))) {
      console.log(`keep   ${url}`);
      continue;
    }
    try {
      const u = new URL(url);
      const r = await fetch(`${u.origin}/robots.txt`, { headers: { "user-agent": config.http.userAgent }, signal: AbortSignal.timeout(15000) }).catch(() => null);
      const rules = r && r.ok ? parseRobots(await r.text(), config.http.userAgent) : [];
      if (!isAllowed(rules, u.pathname + u.search)) {
        console.log(`robots ${url}`);
        continue;
      }
      const res = await fetch(url, { headers: { "user-agent": config.http.userAgent, "accept-language": "is,en" }, signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const ct = res.headers.get("content-type") ?? "";
      const text = /pdf/.test(ct) ? await pdfToText(new Uint8Array(await res.arrayBuffer())) : htmlToText(await res.text(), url);
      writeSnapshot({ url, fetchedAt: new Date().toISOString(), contentType: ct, text });
      console.log(`saved  ${url} (${text.length} chars)`);
      await new Promise((r2) => setTimeout(r2, 1500));
    } catch (e) {
      console.log(`FAILED ${url}: ${(e as Error).message}`);
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
