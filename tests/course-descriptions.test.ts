import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { CURATED_2026 } from "../data/curated/summer-2026";
import { COURSE_DESCRIPTIONS_2026 } from "../data/curated/descriptions-2026";

const dir = path.join(import.meta.dirname, "..", "data", "snapshots");
const norm = (s: string) => s.normalize("NFC").replace(/\s+/g, " ").trim();

/** Snapshot text by page URL (the first line of each snapshot is a JSON header with the URL). */
const snapshots = new Map(
  readdirSync(dir).map((f) => {
    const [header, ...body] = readFileSync(path.join(dir, f), "utf8").split("\n");
    return [JSON.parse(header).url as string, norm(body.join("\n"))];
  }),
);
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

describe("course descriptions (summer 2026)", () => {
  it("every curated course has exactly one description, and every description a curated course", () => {
    const courses = CURATED_2026.flatMap((p) => p.courses.map((c) => `${p.url}#${c.key}`)).sort();
    const described = COURSE_DESCRIPTIONS_2026.map((d) => `${d.page}#${d.key}`).sort();
    expect(described).toEqual(courses);
  });

  it("card summaries are 10–20 words; details at most 80 words, and at least 50 unless the source is thin", () => {
    for (const d of COURSE_DESCRIPTIONS_2026) {
      const id = `${d.key}: `;
      expect(words(d.summary), id + d.summary).toBeGreaterThanOrEqual(10);
      expect(words(d.summary), id + d.summary).toBeLessThanOrEqual(20);
      expect(words(d.details), id + d.details).toBeLessThanOrEqual(80);
      if (!d.thin) expect(words(d.details), id + d.details).toBeGreaterThanOrEqual(50);
    }
  });

  it("every source quote occurs verbatim in the snapshot of its page", () => {
    for (const d of COURSE_DESCRIPTIONS_2026) {
      const text = snapshots.get(d.page);
      expect(text, d.page).toBeDefined();
      expect(d.sources.length, d.key).toBeGreaterThan(0);
      for (const q of d.sources) expect(text!.includes(norm(q)), `${d.key}: ${q}`).toBe(true);
    }
  });
});
