import { describe, it, expect } from "vitest";
import { CURATED_2026 } from "../data/curated/summer-2026";
import { curatedToExtracted } from "@/lib/curated/types";
import { readSnapshot } from "@/lib/ingestion/snapshots";
import { validateExtractedCourse } from "@/lib/validation/checks";
import { buildCases, scoreCase, summarise } from "@/lib/eval/aiEval";

describe("curated summer 2026 dataset", () => {
  const records = CURATED_2026.flatMap((p) => curatedToExtracted(p).map((c) => ({ c, text: readSnapshot(p.url)?.text })));

  it("has an archived snapshot for every page", () => {
    expect(records.every((r) => !!r.text)).toBe(true);
  });

  it("every curated quote is found in its archived page (no unsupported facts)", () => {
    for (const { c, text } of records) {
      const v = validateExtractedCourse(c, { sourceText: text!, season: 2026, now: new Date("2026-11-24") });
      expect(v.ok, c.name).toBe(true);
      expect(v.droppedFields, c.name).toEqual([]);
    }
  });

  it("meets the data targets: ≥100 real sessions across ≥20 providers", () => {
    const sessions = records.reduce((a, r) => a + r.c.sessions.length, 0);
    const providers = new Set(records.map((r) => r.c.providerName));
    expect(sessions).toBeGreaterThanOrEqual(100);
    expect(providers.size).toBeGreaterThanOrEqual(20);
  });

  it("a curator typo in a quote is caught by the validator", () => {
    const { c, text } = records[0];
    const broken = structuredClone(c);
    broken.evidence["sessions.0.priceIsk"] = { snippet: "Vika 1 11. -12. júní (2 dagar) 7.000 kr.", confidence: 1 };
    const v = validateExtractedCourse(broken, { sourceText: text!, season: 2026 });
    expect(v.droppedFields).toContain("sessions.0.priceIsk");
    expect(v.course!.sessions[0].priceIsk).toBeNull();
  });

  it("leaves ambiguous facts empty (Grótta birth-year typos, Klifið times)", () => {
    const grotta = records.filter((r) => r.c.providerName === "Íþróttafélagið Grótta").map((r) => r.c);
    expect(grotta.find((c) => c.name.startsWith("Ævintýra"))!.birthYearMin).toBeNull();
    expect(grotta.find((c) => c.name.startsWith("Knattspyrnu akademía"))!.birthYearMin).toBeNull();
    const klifid = records.filter((r) => r.c.providerName.startsWith("Klifið")).flatMap((r) => r.c.sessions);
    expect(klifid.every((s) => s.startTime === null)).toBe(true);
  });
});

describe("AI evaluation harness (scoring only – no API calls)", () => {
  const cases = buildCases(CURATED_2026);

  it("builds one case per page plus three synthetic variants that really modify the text", () => {
    expect(cases.filter((c) => !c.synthetic)).toHaveLength(CURATED_2026.length);
    for (const id of ["synthetic-soldout", "synthetic-changed", "synthetic-noprice"]) {
      const s = cases.find((c) => c.id === id)!;
      const original = cases.find((c) => !c.synthetic && c.url === s.url)!;
      expect(s.text, id).not.toBe(original.text);
    }
  });

  it("a perfect prediction scores 100% precision and recall", () => {
    const results = cases.filter((c) => !c.synthetic).map((c) => scoreCase(c, structuredClone(c.truth)));
    const s = summarise(results);
    expect(s.overall.precision).toBe(100);
    expect(s.overall.recall).toBe(100);
    expect(s.sessions.matched).toBe(s.sessions.truth);
  });

  it("counts wrong, missed and extra values", () => {
    const c = cases.find((x) => x.id === "vikingur.is")!;
    const pred = structuredClone(c.truth);
    pred[0].sessions[0].priceIsk = 7000; // wrong (and its quote no longer matches → validator drops it → missed)
    pred[0].ageMin = null; // missed
    pred[0].gradeMin = 2; // extra (no evidence → validator removes it → correctNull)
    pred[0].evidence.gradeMin = { snippet: "Aldur7-10 ára", confidence: 0.9 };
    const r = scoreCase(c, pred);
    const by = (f: string, s?: string) => r.fields.find((x) => x.field === f && (s === undefined || x.session === s))!.outcome;
    expect(by("ageMin")).toBe("missed");
    expect(by("gradeMin")).toBe("extra");
    expect(by("priceIsk", "Vika 1 (2 dagar)")).toBe("wrong");
  });

  it("an empty prediction has zero recall and no false positives", () => {
    const c = cases.find((x) => x.id === "grotta.is")!;
    const s = summarise([scoreCase(c, [])]);
    expect(s.overall.recall).toBe(0);
    expect(s.overall.extra).toBe(0);
  });
});
