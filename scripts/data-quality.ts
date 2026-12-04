/** Writes reports/data-quality-<date>.md from the course database (no network). npm run data:quality */
import fs from "node:fs";
import path from "node:path";
import { closeDb } from "@/db";
import { buildQualityReport, reportToMarkdown } from "@/lib/quality/dataQuality";

(async () => {
  const r = await buildQualityReport();
  const md = reportToMarkdown(r);
  fs.mkdirSync("reports", { recursive: true });
  const file = path.join("reports", `data-quality-${r.generatedAt.slice(0, 10)}.md`);
  fs.writeFileSync(file, md);
  console.log(md);
  console.log(`\nWritten to ${file}`);
  await closeDb();
})();
