/**
 * Seed: source registry (with the verified access method for each source) and clearly
 * labelled DEMONSTRATION data for the planning season. Idempotent.
 *
 * Demo providers are FICTIONAL (they do not imitate real clubs) and have no registration links.
 * Real data comes only from the source adapters (`npm run job -- refresh_known`).
 */
import { and, eq } from "drizzle-orm";
import { getDb, schema, type DB } from "./index";
import { config } from "@/lib/config";
import { AREAS, type AreaKey } from "@/lib/domain/areas";
import { addDays } from "@/lib/domain/dates";
import { dedupeKey } from "@/lib/validation/checks";
import { ensureJobSchedules } from "@/lib/jobs/scheduler";
import { RVK_PROGRAMS_URL } from "@/lib/ingestion/adapters/reykjavik";

type SourceSeed = typeof schema.sources.$inferInsert;

const VERIFIED = "Investigated 2026-11-24.";

export const SOURCE_SEEDS: SourceSeed[] = [
  {
    key: "reykjavik",
    name: "Reykjavíkurborg – Sumarnámskeið",
    url: RVK_PROGRAMS_URL,
    adapter: "reykjavik",
    accessMethod: "structured_html",
    accessNotes: `${VERIFIED} Server-rendered HTML (programme page + fee table). No public API found. robots.txt allows these paths. Publishes ages, weekly price and hours; does not publish session dates, birth years or availability.`,
    robotsAllowed: true,
    status: "active",
    supportsAvailability: false,
  },
  {
    key: "rvk-provider-pages",
    name: "Reykjavík programme pages (Siglunes, Borgarbókasafn, Húsdýragarðurinn)",
    url: "https://nautholsvik.is/siglunes/",
    adapter: "provider_pages",
    accessMethod: "ai_extraction",
    accessNotes: `${VERIFIED} Linked from reykjavik.is/sumarnamskeid. Unstructured pages – extracted with AI (requires ANTHROPIC_API_KEY); each quoted value is checked against the page text.`,
    robotsAllowed: null,
    status: "active",
    config: {
      urls: [
        "https://nautholsvik.is/siglunes/",
        "https://borgarbokasafn.is/sumarsmidjurnar-okkar",
        "https://mu.is/dyranamskeid-sumarid-2025-fyrir-10-til-12-ara/",
      ],
    },
  },
  {
    key: "abler",
    name: "Abler – discovery & live availability",
    url: "https://www.abler.io/shop/sitemap.xml",
    adapter: "abler",
    accessMethod: "headless_browser",
    accessNotes: `${VERIFIED} No public/partner API documented (abler.io/developers 404; api.abler.io does not resolve). robots.txt allows /shop/ and lists a sitemap. Pages are client-side rendered; Playwright renders product pages (dates, deadline, price). Used for provider discovery (sitemap) and availability checks of upcoming-season sessions. Summer 2026 products are no longer listed.`,
    robotsAllowed: true,
    status: "active",
    supportsAvailability: true,
  },
  {
    key: "abler-shops",
    name: "Icelandic club shops on Abler (browser + AI)",
    url: "https://www.abler.io/shop/grotta/sumarnamskeid",
    adapter: "provider_pages",
    accessMethod: "headless_browser",
    accessNotes: `${VERIFIED} Club shop pages found during research. Rendered with Playwright (robots.txt allows /shop/), then extracted with AI. Tested 2026-11-24: rendering works, but abler.io answered HTTP 429 (Too Many Requests) after a few page loads even at one request per 15 s, so this source is DISABLED by default. Enable only at a low cadence (e.g. weekly) or under a data agreement with Abler. The crawler pauses a host for 30 min after any 429.`,
    robotsAllowed: true,
    status: "disabled",
    enabled: false,
    config: {
      render: true,
      urls: [
        "https://www.abler.io/shop/grotta/sumarnamskeid",
        "https://www.abler.io/shop/vikingur/ithrottaskoli",
        "https://www.abler.io/shop/stjarnan/sumarnamskeid",
        "https://www.abler.io/shop/klifid/sumarnamskeid",
        "https://www.abler.io/shop/svanir",
        "https://www.abler.io/shop/tennishollin/1",
        "https://www.abler.io/shop/dalabyggd/1",
        "https://www.abler.io/shop/kopavogur",
        "https://www.abler.io/shop/reykjavikurborgsumar",
        "https://www.abler.io/shop/alftanes/sumarnamskeid",
      ],
    },
  },
  {
    key: "curated-2026",
    name: "Summer 2026 – curated from provider pages (historical)",
    url: "https://www.gardabaer.is/ithrottir-og-tomstundir/sumarnamskeid",
    adapter: "curated",
    accessMethod: "manual",
    accessNotes: `${VERIFIED} 11 public pages (clubs, museums, municipalities, one PDF), manually extracted with a verbatim quote for every fact. Quotes are verified against archived snapshots (data/snapshots); each refresh also checks the live pages and flags changes.`,
    robotsAllowed: true,
    status: "active",
    config: { dataset: "summer-2026" },
  },
  {
    key: "fristund",
    name: "Frístund.is (capital-area leisure portal)",
    url: "https://fristund.is",
    adapter: "none",
    accessMethod: "partnership_required",
    accessNotes: `${VERIFIED} Joint information site of Reykjavík, Kópavogur, Hafnarfjörður, Mosfellsbær and Garðabær; aggregates Abler, Vala and Hvirfill. Course listings load client-side from an undocumented internal API, which we do not use without permission. Contact for a data agreement: fristundakort@reykjavik.is.`,
    robotsAllowed: true,
    status: "not_integrated",
    enabled: false,
  },
  {
    key: "vala",
    name: "Vala (sumar.vala.is registration system)",
    url: "https://sumar.vala.is/",
    adapter: "none",
    accessMethod: "partnership_required",
    accessNotes: `${VERIFIED} Client-side (AngularJS) registration app with hash routes (#/workshops); course list requires login/JS. No public API documented. Integration requires an agreement with the operator or municipality.`,
    robotsAllowed: true,
    status: "not_integrated",
    enabled: false,
  },
  {
    key: "hvirfill",
    name: "Hvirfill (Reykjavík events calendar)",
    url: "https://hvirfill.reykjavik.is/",
    adapter: "none",
    accessMethod: "partnership_required",
    accessNotes: `${VERIFIED} hvirfill.is does not resolve; fristund.is names hvirfill.reykjavik.is as the calendar providers can use to list courses. Not yet investigated in detail.`,
    robotsAllowed: null,
    status: "not_integrated",
    enabled: false,
  },
  ...(["kopavogur.is", "hafnarfjordur.is", "gardabaer.is", "mos.is", "akureyri.is"] as const).map(
    (host): SourceSeed => ({
      key: `muni-${host.split(".")[0]}`,
      name: `Municipality: ${host}`,
      url: `https://${host}/`,
      adapter: "provider_pages",
      accessMethod: "ai_extraction",
      accessNotes: "Summer-programme page not yet identified. Add its URL(s) to this source's config and enable it.",
      robotsAllowed: null,
      status: "not_integrated",
      enabled: false,
    }),
  ),
  {
    key: "demo",
    name: "Demonstration data (fictional)",
    url: "https://example.invalid/demo",
    adapter: "none",
    accessMethod: "manual",
    accessNotes: "Fictional providers and sessions for demonstrating the planner. Clearly labelled as demo everywhere. Never refreshed.",
    robotsAllowed: null,
    status: "disabled",
    enabled: false,
    authoritative: false,
  },
];

// ------------------------------------------------------------------ demo data

type DemoCourse = {
  provider: string;
  area: AreaKey;
  venue: string;
  name: string;
  nameEn: string;
  category: string;
  description: string;
  ages?: [number, number];
  birthYears?: [number, number];
  times: [string, string];
  price: number;
  weeks: number[]; // week index from the first Monday of the season window
  weekdays?: number[];
};

const DEMO: DemoCourse[] = [
  { provider: "Ungmennafélagið Sólvangur (demo)", area: "rvk-107", venue: "Sólvangsvöllur", name: "Fótboltaskóli Sólvangs", nameEn: "Football school", category: "football", description: "Fótboltaæfingar, leikir og sund á föstudögum.", ages: [6, 10], times: ["09:00", "12:00"], price: 14900, weeks: [0, 1, 2, 3, 6, 7] },
  { provider: "Ungmennafélagið Sólvangur (demo)", area: "rvk-107", venue: "Sólvangshús", name: "Íþrótta- og leikjanámskeið", nameEn: "Sports & games day camp", category: "multisport", description: "Fjölbreyttar íþróttir og útileikir allan daginn.", ages: [6, 9], times: ["09:00", "16:00"], price: 27900, weeks: [0, 1, 2, 3, 4, 7, 8] },
  { provider: "Siglingaklúbburinn Kría (demo)", area: "rvk-101", venue: "Kríuvör", name: "Siglinganámskeið Kríu", nameEn: "Sailing course", category: "sailing", description: "Kænusiglingar, kajak og öryggi á sjó.", ages: [9, 14], times: ["13:00", "16:00"], price: 21500, weeks: [1, 2, 3, 4, 5] },
  { provider: "Reiðskólinn Hófur (demo)", area: "mosfellsbaer", venue: "Hófsstaðir", name: "Reiðnámskeið fyrir byrjendur", nameEn: "Beginner riding course", category: "horse_riding", description: "Umhirða hesta og reiðkennsla á öruggum hestum.", birthYears: [2014, 2020], times: ["09:00", "12:00"], price: 32000, weeks: [0, 2, 4, 6] },
  { provider: "Listasmiðjan Pensill (demo)", area: "rvk-104-105", venue: "Pensilshúsið", name: "Myndlistarsmiðja", nameEn: "Art workshop", category: "arts", description: "Málun, teikning og leir.", ages: [7, 12], times: ["13:00", "16:00"], price: 18500, weeks: [0, 1, 3, 5, 7] },
  { provider: "Tónlistarskólinn Hljómur (demo)", area: "kopavogur", venue: "Hljómsalur", name: "Hljómsveitarbúðir", nameEn: "Band camp", category: "music", description: "Krakkar stofna hljómsveit og halda tónleika í lok viku.", ages: [10, 15], times: ["10:00", "15:00"], price: 29900, weeks: [2, 6] },
  { provider: "Forritunarskólinn Kóði (demo)", area: "rvk-103-108", venue: "Kóðasetrið", name: "Forritun og vélmenni", nameEn: "Coding & robots", category: "science_tech", description: "Scratch, micro:bit og einföld vélmenni.", ages: [8, 13], times: ["09:00", "12:00"], price: 24900, weeks: [1, 3, 5, 7] },
  { provider: "Náttúruskólinn Mosi (demo)", area: "rvk-110", venue: "Elliðaárdalur", name: "Útivistarnámskeið í Elliðaárdal", nameEn: "Outdoor adventure", category: "nature", description: "Fjallganga, skordýraleit og eldun á prímus.", ages: [7, 11], times: ["09:00", "15:00"], price: 22000, weeks: [0, 1, 2, 3, 4, 5, 6, 7, 8] },
  { provider: "Sundfélagið Marsvín (demo)", area: "hafnarfjordur", venue: "Marsvínslaug", name: "Sundnámskeið", nameEn: "Swimming lessons", category: "swimming", description: "Sundkennsla í litlum hópum.", ages: [5, 9], times: ["08:30", "09:30"], price: 9900, weeks: [0, 1, 2, 3], weekdays: [1, 2, 3, 4] },
  { provider: "Leikhússmiðjan Tjaldið (demo)", area: "rvk-101", venue: "Tjaldið", name: "Leiklistarnámskeið", nameEn: "Theatre camp", category: "theatre", description: "Spuni, búningar og sýning fyrir foreldra.", ages: [8, 12], times: ["09:00", "13:00"], price: 26000, weeks: [3, 4, 7] },
  { provider: "Knattspyrnufélagið Hraunar (demo)", area: "gardabaer", venue: "Hraunvöllur", name: "Knattspyrnuskóli Hrauna", nameEn: "Football school", category: "football", description: "Tæknikennsla og leikir fyrir alla getustig.", birthYears: [2015, 2019], times: ["13:00", "16:00"], price: 12900, weeks: [0, 1, 2, 3, 4, 5] },
  { provider: "Fimleikafélagið Stökk (demo)", area: "rvk-112", venue: "Stökkhöllin", name: "Fimleikabúðir", nameEn: "Gymnastics camp", category: "gymnastics", description: "Fimleikar, trampólín og leikir.", ages: [6, 11], times: ["09:00", "15:00"], price: 28500, weeks: [1, 3, 5] },
  { provider: "Bókasafnið Hlaða (demo)", area: "rvk-109-111", venue: "Hlaða", name: "Sögusmiðja", nameEn: "Story workshop", category: "reading_writing", description: "Krakkar skrifa og myndskreyta eigin sögu. Ókeypis.", ages: [9, 13], times: ["13:00", "15:00"], price: 0, weeks: [2, 4, 6], weekdays: [2, 3, 4] },
  { provider: "Frístundaheimilið Lundur (demo)", area: "rvk-109-111", venue: "Lundur", name: "Sumarfrístund Lundar", nameEn: "Summer day care", category: "day_camp", description: "Heilsdags sumarfrístund með ferðum og leikjum.", ages: [6, 9], times: ["08:30", "16:30"], price: 16173, weeks: [0, 1, 2, 3, 4, 7, 8, 9] },
];

/** Deterministic availability mix so every status appears in the demo. */
function demoAvailability(i: number, w: number): { availability: typeof schema.sessions.$inferInsert.availability; capacity: number | null } {
  const k = (i * 7 + w * 3) % 11;
  if (k === 0) return { availability: "sold_out", capacity: 0 };
  if (k === 1) return { availability: "waitlist", capacity: 0 };
  if (k === 2) return { availability: "limited", capacity: 3 };
  if (k === 3 || k === 4) return { availability: "unknown", capacity: null };
  if (k === 5) return { availability: "not_yet_open", capacity: null };
  return { availability: "open", capacity: null };
}

export async function seedDemo(db: DB) {
  const season = config.planningSeason;
  const firstMonday = (() => {
    let d = `${season}-06-09`;
    while (new Date(d).getUTCDay() !== 1) d = addDays(d, 1);
    return d;
  })();
  const [demoSource] = await db.select().from(schema.sources).where(eq(schema.sources.key, "demo"));
  const now = new Date();
  let created = 0;
  for (let i = 0; i < DEMO.length; i++) {
    const d = DEMO[i];
    const slug = d.provider.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-");
    let [provider] = await db.select().from(schema.providers).where(eq(schema.providers.slug, slug));
    if (!provider) [provider] = await db.insert(schema.providers).values({ name: d.provider, slug, municipality: AREAS[d.area].municipality }).returning();
    const key = dedupeKey({ providerName: d.provider, name: d.name, season });
    const [exists] = await db.select().from(schema.courses).where(eq(schema.courses.dedupeKey, key));
    if (exists) continue;
    const jitter = ((i * 37) % 10) / 1000;
    const [course] = await db
      .insert(schema.courses)
      .values({
        providerId: provider.id,
        sourceId: demoSource?.id ?? null,
        name: d.name,
        nameEn: d.nameEn,
        description: d.description,
        category: d.category,
        municipality: AREAS[d.area].municipality,
        venue: d.venue,
        lat: AREAS[d.area].lat + jitter,
        lng: AREAS[d.area].lng - jitter,
        ageMin: d.ages?.[0] ?? null,
        ageMax: d.ages?.[1] ?? null,
        birthYearMin: d.birthYears?.[0] ?? null,
        birthYearMax: d.birthYears?.[1] ?? null,
        eligibilityText: d.ages ? `${d.ages[0]}–${d.ages[1]} ára` : d.birthYears ? `Börn fædd ${d.birthYears[0]}–${d.birthYears[1]}` : null,
        registrationUrl: null,
        registrationUrlKind: null,
        sourceUrl: null,
        season,
        dataStatus: "demo",
        lastVerifiedAt: null,
        dedupeKey: key,
        cancelled: false,
      })
      .returning();
    created++;
    for (const w of d.weeks) {
      const start = addDays(firstMonday, w * 7);
      const end = addDays(start, 4);
      const { availability, capacity } = demoAvailability(i, w);
      const cancelled = i === 6 && w === 5; // one cancelled session to demonstrate AV-4
      await db.insert(schema.sessions).values({
        courseId: course.id,
        externalKey: `demo-w${w}`,
        label: `Vika ${w + 1}`,
        startDate: start,
        endDate: end,
        weekdays: d.weekdays ?? null,
        startTime: d.times[0],
        endTime: d.times[1],
        priceIsk: d.price,
        availability: cancelled ? "cancelled" : availability,
        capacityRemaining: capacity,
        registrationOpensAt: availability === "not_yet_open" ? new Date(`${season}-03-15T10:00:00Z`) : null,
        availabilityCheckedAt: now,
        lastVerifiedAt: null,
      });
    }
    await db.insert(schema.fieldEvidence).values({
      entity: "course",
      entityId: course.id,
      field: "*",
      value: null,
      snippet: "Demonstration data – fictional course created for the prototype.",
      sourceUrl: null,
      method: "demo",
      confidence: null,
      observedAt: now,
    });
  }
  return created;
}

export async function seedSources(db: DB) {
  for (const s of SOURCE_SEEDS) {
    // Descriptive fields are kept in sync with the code; operational state (enabled/status/config cursor) is not overwritten.
    await db
      .insert(schema.sources)
      .values(s)
      .onConflictDoUpdate({
        target: schema.sources.key,
        set: {
          name: s.name,
          url: s.url,
          adapter: s.adapter,
          accessMethod: s.accessMethod,
          accessNotes: s.accessNotes,
          supportsAvailability: s.supportsAvailability ?? false,
          // Safety-relevant decisions made in code (e.g. disabling a source that rate-limits us) are applied too.
          ...(s.enabled === false ? { enabled: false, status: s.status ?? "disabled" } : {}),
        },
      });
  }
}

/**
 * Recompute dedupe keys after the key format changed. If two rows now share a key, the older row
 * (which may be referenced by parents' saved courses) is kept and the newer one removed.
 */
export async function normalizeDedupeKeys(db: DB): Promise<{ updated: number; merged: number }> {
  const rows = await db
    .select({ id: schema.courses.id, name: schema.courses.name, season: schema.courses.season, key: schema.courses.dedupeKey, provider: schema.providers.name })
    .from(schema.courses)
    .innerJoin(schema.providers, eq(schema.providers.id, schema.courses.providerId))
    .orderBy(schema.courses.id);
  const seen = new Map<string, number>();
  let updated = 0;
  let merged = 0;
  for (const r of rows) {
    const key = dedupeKey({ providerName: r.provider, name: r.name, season: r.season });
    const keep = seen.get(key);
    if (keep != null) {
      await db.delete(schema.courses).where(eq(schema.courses.id, r.id));
      await db
        .update(schema.reviewItems)
        .set({ state: "resolved", resolvedAt: new Date(), resolutionNote: `Merged into course #${keep} (dedupe key migration)` })
        .where(and(eq(schema.reviewItems.kind, "duplicate"), eq(schema.reviewItems.entityId, keep), eq(schema.reviewItems.state, "open")));
      merged++;
      continue;
    }
    seen.set(key, r.id);
    if (key !== r.key) {
      await db.update(schema.courses).set({ dedupeKey: `${key}#migrating${r.id}` }).where(eq(schema.courses.id, r.id));
      updated++;
    }
  }
  // second pass: drop the temporary suffix
  for (const [key, id] of seen) await db.update(schema.courses).set({ dedupeKey: key }).where(eq(schema.courses.id, id));
  return { updated, merged };
}

/** Remove the fictional demo courses (and anything that referenced them). */
export async function removeFictionalDemo(db: DB): Promise<number> {
  const rows = await db.delete(schema.courses).where(eq(schema.courses.dataStatus, "demo")).returning({ id: schema.courses.id });
  return rows.length;
}

export async function seedAll(opts: { fictional: boolean }) {
  const db = await getDb();
  await seedSources(db);
  await ensureJobSchedules();
  const keys = await normalizeDedupeKeys(db);
  const { importCuratedOffline } = await import("@/lib/jobs/run");
  const curated = await importCuratedOffline("summer-2026");
  const providerImages = await applyProviderImages(db);
  const descriptions = await applyCourseDescriptions(db);
  const grouped = await applyCourseGroups(db);
  let demo = 0;
  let removed = 0;
  if (opts.fictional) demo = await seedDemo(db);
  else removed = await removeFictionalDemo(db);
  return { sources: SOURCE_SEEDS.length, curated, providerImages, descriptions, grouped, demoCourses: demo, removedFictional: removed, dedupeKeys: keys };
}

/**
 * Attach the English card summary and activity details (data/curated/descriptions-2026.ts) to the
 * summer 2026 courses. A curated course is found by its provider and name, as the import stores it.
 */
export async function applyCourseDescriptions(db: DB): Promise<number> {
  const { COURSE_DESCRIPTIONS_2026 } = await import("../../data/curated/descriptions-2026");
  const { CURATED_2026 } = await import("../../data/curated/summer-2026");
  const byId = new Map(COURSE_DESCRIPTIONS_2026.map((d) => [`${d.page}#${d.key}`, d]));
  let updated = 0;
  for (const page of CURATED_2026) {
    for (const c of page.courses) {
      const desc = byId.get(`${page.url}#${c.key}`);
      if (!desc) continue;
      const [provider] = await db.select({ id: schema.providers.id }).from(schema.providers).where(eq(schema.providers.name, c.provider ?? page.provider));
      if (!provider) continue;
      const rows = await db
        .update(schema.courses)
        .set({ summary: desc.summary, details: desc.details })
        .where(and(eq(schema.courses.providerId, provider.id), eq(schema.courses.season, 2026), eq(schema.courses.name, c.name)))
        .returning({ id: schema.courses.id });
      updated += rows.length;
    }
  }
  return updated;
}

/**
 * Mark the variants of one activity (CuratedCourse.group) so Explore shows them as one card.
 * The key is namespaced by page URL, so groups never merge across providers' pages.
 */
export async function applyCourseGroups(db: DB): Promise<number> {
  const { CURATED_2026 } = await import("../../data/curated/summer-2026");
  let updated = 0;
  for (const page of CURATED_2026) {
    for (const c of page.courses) {
      const [provider] = await db.select({ id: schema.providers.id }).from(schema.providers).where(eq(schema.providers.name, c.provider ?? page.provider));
      if (!provider) continue;
      const rows = await db
        .update(schema.courses)
        .set(c.group ? { groupKey: `${page.url}#${c.group.key}`, groupName: c.group.name, groupNameEn: c.group.nameEn ?? null } : { groupKey: null, groupName: null, groupNameEn: null })
        .where(and(eq(schema.courses.providerId, provider.id), eq(schema.courses.season, 2026), eq(schema.courses.name, c.name)))
        .returning({ id: schema.courses.id });
      if (c.group) updated += rows.length;
    }
  }
  return updated;
}

/** Attach the providers' own photos (data/curated/images-2026.ts) to their summer 2026 courses. */
export async function applyProviderImages(db: DB): Promise<number> {
  const { PROVIDER_IMAGES_2026 } = await import("../../data/curated/images-2026");
  let updated = 0;
  for (const img of PROVIDER_IMAGES_2026) {
    const [provider] = await db.select({ id: schema.providers.id }).from(schema.providers).where(eq(schema.providers.name, img.provider));
    if (!provider) continue;
    const rows = await db
      .select({ id: schema.courses.id, name: schema.courses.name })
      .from(schema.courses)
      .where(and(eq(schema.courses.providerId, provider.id), eq(schema.courses.season, 2026)));
    for (const r of rows) {
      if (img.courses && !img.courses.includes(r.name)) continue;
      await db
        .update(schema.courses)
        .set({ imageUrl: img.file, imageCredit: img.credit, imageLicense: img.license, imageSourceUrl: img.pageUrl })
        .where(eq(schema.courses.id, r.id));
      updated++;
    }
  }
  return updated;
}
