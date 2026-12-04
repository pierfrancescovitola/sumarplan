import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { buildReykjavikCourses, parseFeeTable, findAgeRange, parseTimeRange } from "@/lib/ingestion/adapters/reykjavik";
import { parseRobots, isAllowed } from "@/lib/ingestion/robots";
import { normaliseForHash, hashContent } from "@/lib/ingestion/http";
import { htmlToText } from "@/lib/ingestion/html";
import { fromJsonLd } from "@/lib/ingestion/adapters/providerPages";
import { parseSitemapLocs, shopFromProductUrl } from "@/lib/ingestion/adapters/abler";
import { validateExtractedCourse } from "@/lib/validation/checks";

const fx = (f: string) => fs.readFileSync(path.join(import.meta.dirname, "fixtures", f), "utf8");

describe("Reykjavík adapter (real page snapshots, 2026-11-24)", () => {
  const fees = parseFeeTable(fx("reykjavik-gjaldskra.html"));
  const courses = buildReykjavikCourses(fx("reykjavik-sumarnamskeid.html"), fees);

  it("parses the summer fee table", () => {
    expect(fees.season).toBe(2026);
    expect(fees.weekly.find((w) => w.days === 5)).toMatchObject({ price: 16173, time: "Kl. 8:30-16:30" });
    expect(fees.weekly).toHaveLength(5);
  });

  it("extracts one course per programme with original Icelandic names", () => {
    expect(courses.map((c) => c.name)).toEqual([
      "Félagsmiðstöðvar og frístundaheimili",
      "Siglunes",
      "Fjölskyldu- og húsdýragarðurinn",
      "Sumarsmiðjur Borgarbókasafnsins",
      "Sumarnámskeið Borgarsögusafns Reykjavíkur",
    ]);
  });

  it("only records facts the pages actually state, each with evidence", () => {
    for (const c of courses) {
      const v = validateExtractedCourse(c, { season: 2027 });
      expect(v.ok).toBe(true);
      expect(c.birthYearMin).toBeNull(); // not published
      for (const s of c.sessions) {
        expect(s.startDate).toBeNull(); // the city does not publish dates
        expect(s.availability).toBe("unknown"); // never inferred
      }
      if (c.ageMin != null) expect(c.evidence.ageMin.snippet).toMatch(/ára/);
    }
    const fristund = courses[0];
    expect(fristund).toMatchObject({ ageMin: 6, ageMax: 9, season: 2026, registrationUrlKind: "provider" });
    expect(fristund.sessions[0]).toMatchObject({ priceIsk: 16173, startTime: "08:30", endTime: "16:30" });
    expect(fristund.evidence["sessions.0.priceIsk"].sourceUrl).toMatch(/gjaldskrar/);
    expect(courses[4]).toMatchObject({ ageMin: 8, ageMax: 9, season: null }); // "8 og 9 ára", no year stated
  });

  it("helpers parse Icelandic formats", () => {
    expect(findAgeRange("fyrir börn á aldrinum 6–9 ára")).toMatchObject({ min: 6, max: 9 });
    expect(parseTimeRange("Kl. 8:30-16:30")).toEqual(["08:30", "16:30"]);
  });
});

describe("change detection (JOB-3)", () => {
  it("ignores scripts, comments and whitespace when hashing", () => {
    const a = `<html><script>var t=${Date.now()}</script><body><p>Verð  16.173</p><!-- build 1 --></body></html>`;
    const b = `<html><script>var t=0</script><body>\n<p>Verð 16.173</p><!-- build 2 --></body></html>`;
    expect(hashContent(normaliseForHash(a))).toBe(hashContent(normaliseForHash(b)));
    const c = b.replace("16.173", "17.000");
    expect(hashContent(normaliseForHash(c))).not.toBe(hashContent(normaliseForHash(b)));
  });
});

describe("robots.txt", () => {
  const rules = parseRobots("User-agent: harsilbot\nDisallow: /\n\nUser-agent: *\nDisallow: /oauth/\nDisallow: /namskeid-old/\nAllow: /namskeid-old/open$\n", "SumarplanBot/0.1");
  it("applies the * group and longest-match", () => {
    expect(isAllowed(rules, "/shop/club")).toBe(true);
    expect(isAllowed(rules, "/oauth/login")).toBe(false);
    expect(isAllowed(rules, "/namskeid-old/x")).toBe(false);
    expect(isAllowed(rules, "/namskeid-old/open")).toBe(true);
  });
  it("empty Disallow allows everything", () => {
    expect(isAllowed(parseRobots("User-agent: *\nDisallow:", "x"), "/anything")).toBe(true);
  });
});

describe("structured data first (JOB-4)", () => {
  it("maps schema.org Event JSON-LD without AI", () => {
    const html = `<script type="application/ld+json">${JSON.stringify({
      "@type": "Event",
      name: "Reiðnámskeið vika 1",
      startDate: "2027-06-14T09:00",
      endDate: "2027-06-18T12:00",
      location: { name: "Reiðhöllin" },
      offers: { price: "32000", priceCurrency: "ISK", availability: "https://schema.org/SoldOut", url: "/skraning/1" },
    })}</script>`;
    const [c] = fromJsonLd(html, "https://example.is/namskeid", "Hestamannafélag");
    expect(c.sessions[0]).toMatchObject({ startDate: "2027-06-14", startTime: "09:00", endTime: "12:00", priceIsk: 32000, availability: "sold_out" });
    expect(c.registrationUrl).toBe("https://example.is/skraning/1");
    expect(c.category).toBe("horse_riding");
    expect(validateExtractedCourse(c, { season: 2027 }).ok).toBe(true);
  });
});

describe("Abler discovery helpers", () => {
  it("parses sitemap locs and shop URLs", () => {
    const xml = "<urlset><url><loc>https://www.abler.io/shop/fjolnir/fotbolti/product/Q2x1YlNlcnZpY2U6MQ==/</loc></url></urlset>";
    const [loc] = parseSitemapLocs(xml);
    expect(shopFromProductUrl(loc)).toEqual({ shopUrl: "https://www.abler.io/shop/fjolnir", slug: "fjolnir" });
  });
});

describe("html → text", () => {
  it("keeps links and table rows so evidence can be quoted", () => {
    const t = htmlToText('<main><p>Skráning <a href="/s">hér</a></p><table><tr><td>Vika 1</td><td>14.–18. júní</td></tr></table></main>', "https://x.is/a");
    expect(t).toContain("hér [https://x.is/s]");
    expect(t).toContain("Vika 1 | 14.–18. júní");
  });
});

describe("rate limiting (HTTP 429)", () => {
  it("pauses a host after it asks us to slow down", async () => {
    const { acquireHost, markRateLimited, HostCooldownError } = await import("@/lib/ingestion/hostLimits");
    markRateLimited("throttled.example.is", 60);
    await expect(acquireHost("throttled.example.is")).rejects.toBeInstanceOf(HostCooldownError);
  });
});

describe("Abler availability parsing (explicit statements only)", () => {
  it("maps explicit phrases and leaves everything else unknown", async () => {
    const { parseAblerAvailability } = await import("@/lib/ingestion/adapters/abler");
    const now = new Date("2027-05-01T12:00:00Z");
    expect(parseAblerAvailability("Vika 1 … Uppselt", now)).toMatchObject({ availability: "sold_out", capacity: 0 });
    expect(parseAblerAvailability("Aðeins 3 laus pláss", now)).toMatchObject({ availability: "limited", capacity: 3 });
    expect(parseAblerAvailability("Skrá á biðlista", now).availability).toBe("waitlist");
    expect(parseAblerAvailability("Skráning lokar: 01. feb. 2027 Frítt Halda áfram í skráningu", now).availability).toBe("closed");
    expect(parseAblerAvailability("Skráning lokar: 01. jún. 2027 15.000 kr Halda áfram í skráningu", now).availability).toBe("open");
    expect(parseAblerAvailability("Sumarnámskeið 15.000 kr", now)).toMatchObject({ availability: "unknown", quote: null });
  });
});
