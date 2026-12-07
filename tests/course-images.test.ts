import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import { CATEGORY_IMAGES, categoryImage } from "@/lib/domain/categoryImages";
import { CATEGORY_KEYS } from "@/lib/domain/taxonomy";
import { curatedToExtracted } from "@/lib/curated/types";
import { CURATED_2026 } from "../data/curated/summer-2026";
import { PROVIDER_IMAGES_2026 } from "../data/curated/images-2026";

const publicFile = (src: string) => path.join(import.meta.dirname, "..", "public", src);

describe("category photos", () => {
  it("every category resolves to an existing, attributed, non-share-alike photo", () => {
    for (const cat of CATEGORY_KEYS) {
      const img = categoryImage(cat);
      expect(existsSync(publicFile(img.src)), cat).toBe(true);
      expect(img.credit, cat).not.toBe("");
      expect(img.license, cat).not.toMatch(/SA/);
      expect(img.sourceUrl, cat).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    }
  });

  it("unknown or missing categories fall back to the day-camp photo", () => {
    expect(categoryImage(null)).toBe(CATEGORY_IMAGES.day_camp);
    expect(categoryImage("not-a-category")).toBe(CATEGORY_IMAGES.day_camp);
  });
});

describe("provider photos (summer 2026)", () => {
  const courses = CURATED_2026.flatMap((p) => curatedToExtracted(p));

  it("every photo file exists and records its source and reuse status", () => {
    for (const img of PROVIDER_IMAGES_2026) {
      expect(existsSync(publicFile(img.file)), img.file).toBe(true);
      expect(img.originalUrl).toMatch(/^https:\/\//);
      expect(img.pageUrl).toMatch(/^https:\/\//);
      expect(img.license).not.toBe("");
    }
  });

  it("every entry matches at least one curated course of that provider", () => {
    for (const img of PROVIDER_IMAGES_2026) {
      const own = courses.filter((c) => c.providerName === img.provider);
      expect(own.length, img.provider).toBeGreaterThan(0);
      for (const name of img.courses ?? []) expect(own.map((c) => c.name), img.provider).toContain(name);
    }
  });
});
