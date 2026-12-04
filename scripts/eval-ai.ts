/**
 * `npm run eval:ai` – run the AI extractor on every evaluation case and write a report with the
 * ACTUAL measured results to reports/ai-eval-<date>.md (+ .json) and the eval_runs table.
 * Requires ANTHROPIC_API_KEY. Costs money: ~14 extraction calls. `--only <id>` runs one case.
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { CURATED_2026 } from "../data/curated/summer-2026";
import { buildCases, scoreCase, summarise, type CaseResult } from "@/lib/eval/aiEval";
import { extractCoursesWithAI } from "@/lib/ai/extract";
import { aiAvailable, describeAiError } from "@/lib/ai/client";
import { estimateCostUsd } from "@/lib/ai/cost";
import { config } from "@/lib/config";
import { getDb, schema, closeDb } from "@/db";

async function main() {
  if (!aiAvailable()) {
    console.error("ANTHROPIC_API_KEY is not set – the evaluation calls the real AI model and cannot run without it.\nAdd the key to .env and run `npm run eval:ai` again.");
    process.exit(2);
  }
  const onlyIdx = process.argv.indexOf("--only");
  const only = onlyIdx > 0 ? process.argv[onlyIdx + 1] : null;
  const cases = buildCases(CURATED_2026).filter((c) => !only || c.id === only);
  console.log(`Evaluating ${cases.length} case(s) with ${config.ai.model}…`);
  const results: CaseResult[] = [];
  for (const c of cases) {
    process.stdout.write(`  ${c.id} … `);
    try {
      const r = await extractCoursesWithAI({ url: c.url, text: c.text, planningSeason: 2026 });
      const scored = scoreCase(c, r.courses);
      results.push({ ...scored, usage: { inputTokens: r.usage.inputTokens, outputTokens: r.usage.outputTokens, costUsd: estimateCostUsd(r.model, r.usage.inputTokens, r.usage.outputTokens), durationMs: r.durationMs, model: r.model } });
      const s = summarise([results.at(-1)!]);
      console.log(`precision ${s.overall.precision}% recall ${s.overall.recall}% (${scored.matchedSessions}/${scored.truthSessions} sessions)`);
    } catch (e) {
      results.push({ ...scoreCase(c, []), error: describeAiError(e) });
      console.log(`ERROR ${describeAiError(e)}`);
    }
  }
  const summary = summarise(results);
  const date = new Date().toISOString().slice(0, 10);
  const dir = path.join(process.cwd(), "reports");
  fs.mkdirSync(dir, { recursive: true });
  const base = path.join(dir, `ai-eval-${date}`);
  fs.writeFileSync(`${base}.json`, JSON.stringify({ model: config.ai.model, date, summary, results }, null, 2));
  fs.writeFileSync(`${base}.md`, renderReport(config.ai.model, date, summary, results));
  const db = await getDb();
  await db.insert(schema.evalRuns).values({ model: config.ai.model, summary: summary as unknown as Record<string, unknown>, cases: results as unknown as unknown[], reportPath: `${base}.md` });
  await closeDb();
  console.log(`\nOverall precision ${summary.overall.precision}% · recall ${summary.overall.recall}% · cost ≈ $${summary.usage.costUsd}\nReport: ${base}.md`);
}

function renderReport(model: string, date: string, s: ReturnType<typeof summarise>, results: CaseResult[]): string {
  const row = (name: string, m: { correct: number; wrong: number; missed: number; extra: number; precision: number | null; recall: number | null }) =>
    `| ${name} | ${m.correct} | ${m.wrong} | ${m.missed} | ${m.extra} | ${m.precision ?? "—"}% | ${m.recall ?? "—"}% |`;
  const lines = [
    `# AI extraction evaluation – ${date}`,
    ``,
    `Model: \`${model}\`. Ground truth: ${s.courses.truth} manually curated course records (${s.sessions.truth} sessions) from ${results.filter((r) => !r.synthetic).length} archived Icelandic provider pages, plus ${results.filter((r) => r.synthetic).length} clearly labelled synthetic variants.`,
    `Every AI value passed through the production validator (the quoted evidence must appear in the page) before scoring.`,
    ``,
    `## Summary (measured)`,
    ``,
    `| | correct | wrong | missed | extra | precision | recall |`,
    `|---|---|---|---|---|---|---|`,
    row("**All fields**", s.overall),
    ...Object.entries(s.byField).map(([f, m]) => row(f, m)),
    ``,
    `- Courses matched: ${s.courses.matched}/${s.courses.truth} (AI found ${s.courses.extra} additional course(s) not in the curated set – not scored).`,
    `- Sessions matched: ${s.sessions.matched}/${s.sessions.truth} (${s.sessions.extra} extra).`,
    `- Values removed by evidence validation: ${s.droppedByValidator}; records rejected: ${s.rejectedRecords}.`,
    `- Usage: ${s.usage.inputTokens.toLocaleString("en")} input + ${s.usage.outputTokens.toLocaleString("en")} output tokens, ≈ $${s.usage.costUsd} (list price estimate), ${Math.round(s.usage.durationMs / 1000)} s total.`,
    ``,
    `"extra" = the AI produced a value where the curator recorded none (not stated or ambiguous on the page). Some of these may be defensible inferences; they are listed per case below.`,
    ``,
    `## Cases`,
  ];
  for (const r of results) {
    const m = summarise([r]).overall;
    lines.push(``, `### ${r.title}${r.synthetic ? " *(synthetic variant)*" : ""}`, ``, `Tests: ${r.tests.join("; ") || "—"}`, ``);
    if (r.error) { lines.push(`**Error:** ${r.error}`); continue; }
    lines.push(`Precision ${m.precision ?? "—"}% · recall ${m.recall ?? "—"}% · sessions ${r.matchedSessions}/${r.truthSessions} · dropped by validator ${r.droppedByValidator}${r.usage ? ` · ${r.usage.inputTokens}+${r.usage.outputTokens} tokens` : ""}`);
    const problems = r.fields.filter((f) => f.outcome === "wrong" || f.outcome === "missed" || f.outcome === "extra");
    if (problems.length) {
      lines.push(``, `| course | session | field | curated | AI | outcome |`, `|---|---|---|---|---|---|`);
      for (const f of problems.slice(0, 40)) lines.push(`| ${f.course} | ${f.session ?? ""} | ${f.field} | ${JSON.stringify(f.truth)} | ${JSON.stringify(f.predicted)} | ${f.outcome} |`);
      if (problems.length > 40) lines.push(`| … ${problems.length - 40} more | | | | | |`);
    }
    if (r.extraCourses.length) lines.push(``, `Additional courses found by the AI: ${r.extraCourses.join(", ")}`);
  }
  return lines.join("\n") + "\n";
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
