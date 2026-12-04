/**
 * Integration tests against a throwaway embedded Postgres (PGlite) database.
 * Covers persistence, versioning, evidence, conflicts, change notifications, failed refreshes
 * (stale marking) and the planner's use of registered courses and blocked dates.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sumarplan-test-"));
process.env.PGLITE_DIR = dir;
delete process.env.DATABASE_URL;
process.env.CRAWLER_PER_HOST_DELAY_MS = "0";
process.env.CRAWLER_MAX_RETRIES = "0";
(process.env as Record<string, string>).NODE_ENV = "test";

type Mods = {
  db: typeof import("@/db");
  persist: typeof import("@/lib/ingestion/persist");
  jobs: typeof import("@/lib/jobs/run");
  load: typeof import("@/lib/planner/load");
  solver: typeof import("@/lib/optimizer/solver");
  seed: typeof import("@/db/seed");
  schema: typeof import("@/lib/validation/schema");
};
let m: Mods;
let sourceA: { id: number } & Record<string, unknown>;
let sourceB: { id: number } & Record<string, unknown>;

function extracted(over: Record<string, unknown> = {}, session: Record<string, unknown> = {}) {
  const s = { ...m.schema.emptySession("w1"), label: "Vika 1", startDate: "2027-06-14", endDate: "2027-06-18", startTime: "09:00", endTime: "12:00", priceIsk: 15000, availability: "open", ...session };
  return {
    externalKey: "test-course",
    name: "Fótboltaskóli Prófunar",
    nameEn: null,
    providerName: "Prófunarfélagið",
    providerWebsite: null,
    description: "Test",
    category: "football",
    municipality: "Reykjavík",
    venue: "Völlurinn",
    address: null,
    lat: 64.14,
    lng: -21.94,
    ageMin: 6,
    ageMax: 10,
    birthYearMin: null,
    birthYearMax: null,
    gradeMin: null,
    gradeMax: null,
    eligibilityText: "6–10 ára",
    registrationUrl: "https://example.is/skraning",
    registrationUrlKind: "course",
    sourceUrl: "https://example.is/namskeid",
    season: 2027,
    cancelled: false,
    sessions: [s],
    evidence: { ageMin: { snippet: "6–10 ára", confidence: 1 }, "sessions.0.priceIsk": { snippet: "15.000 kr.", confidence: 1 } },
    method: "structured",
    ...over,
  } as import("@/lib/validation/schema").ExtractedCourse;
}

beforeAll(async () => {
  m = {
    db: await import("@/db"),
    persist: await import("@/lib/ingestion/persist"),
    jobs: await import("@/lib/jobs/run"),
    load: await import("@/lib/planner/load"),
    solver: await import("@/lib/optimizer/solver"),
    seed: await import("@/db/seed"),
    schema: await import("@/lib/validation/schema"),
  };
  const db = await m.db.getDb();
  const s = m.db.schema;
  [sourceA] = await db.insert(s.sources).values({ key: "a", name: "Source A", url: "https://example.is/namskeid", adapter: "provider_pages", accessMethod: "structured_html" }).returning();
  [sourceB] = await db.insert(s.sources).values({ key: "b", name: "Source B", url: "https://other.example.is/", adapter: "provider_pages", accessMethod: "structured_html" }).returning();
});

afterAll(async () => {
  await m.db.closeDb();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("persistence pipeline", () => {
  it("creates a verified course with sessions and evidence", async () => {
    const stats = await m.persist.persistCourses([extracted()], sourceA as never, { jobRunId: null });
    expect(stats.created).toBe(1);
    const db = await m.db.getDb();
    const [c] = await db.select().from(m.db.schema.courses);
    expect(c.dataStatus).toBe("verified");
    const ev = await db.select().from(m.db.schema.fieldEvidence);
    expect(ev.map((e) => e.field).sort()).toEqual(["ageMin", "priceIsk"]);
  });

  it("versions changes and notifies parents of registered sessions without removing them (AV-4)", async () => {
    const db = await m.db.getDb();
    const s = m.db.schema;
    const [hh] = await db.insert(s.households).values({ token: "t1" }).returning();
    const [child] = await db.insert(s.children).values({ householdId: hh.id, nickname: "Test", birthYear: 2018 }).returning();
    const [sess] = await db.select().from(s.sessions);
    await db.insert(s.childSessions).values({ childId: child.id, sessionId: sess.id, status: "registered", locked: true });

    const stats = await m.persist.persistCourses([extracted({}, { startTime: "10:00", endTime: "13:00" })], sourceA as never, { jobRunId: null });
    expect(stats.notificationsSent).toBe(1);
    const versions = await db.select().from(s.recordVersions);
    expect(versions.some((v) => v.entity === "session" && (v.after as Record<string, unknown>)?.startTime === "10:00")).toBe(true);
    const [n] = await db.select().from(s.notifications);
    expect(n.kind).toBe("course_changed");
    const [still] = await db.select().from(s.childSessions);
    expect(still.status).toBe("registered");
    expect(still.locked).toBe(true);

    // cancellation → cancellation alert, still not removed
    await m.persist.persistCourses([extracted({}, { startTime: "10:00", endTime: "13:00", availability: "cancelled" })], sourceA as never, { jobRunId: null });
    const ns = await db.select().from(s.notifications);
    expect(ns.map((x) => x.kind)).toContain("course_cancelled");
    expect((await db.select().from(s.childSessions)).length).toBe(1);
  });

  it("rejects inconsistent records into the review queue", async () => {
    const bad = extracted({ externalKey: "bad", name: "Annað námskeið" }, { endDate: "2027-06-01" });
    const stats = await m.persist.persistCourses([bad], sourceA as never, { jobRunId: null });
    expect(stats.rejected).toBe(1);
    const db = await m.db.getDb();
    const items = await db.select().from(m.db.schema.reviewItems);
    expect(items.some((i) => i.kind === "validation_error")).toBe(true);
  });

  it("flags disagreements between sources instead of overwriting (ACC-6)", async () => {
    const stats = await m.persist.persistCourses([extracted({ venue: "Annar völlur" }, { startTime: "10:00", endTime: "13:00", availability: "cancelled", priceIsk: 18000 })], sourceB as never, { jobRunId: null });
    expect(stats.flagged).toBeGreaterThan(0);
    const db = await m.db.getDb();
    const [c] = await db.select().from(m.db.schema.courses);
    expect(c.venue).toBe("Völlurinn");
    const [sess] = await db.select().from(m.db.schema.sessions);
    expect(sess.priceIsk).toBe(15000);
    const conflicts = (await db.select().from(m.db.schema.reviewItems)).filter((i) => i.kind === "conflict");
    expect(conflicts.length).toBeGreaterThanOrEqual(2);
  });

  it("labels a previous-season course historical", async () => {
    await m.persist.persistCourses([extracted({ externalKey: "old", name: "Gamalt námskeið", season: 2026 }, { startDate: "2026-06-15", endDate: "2026-06-19" })], sourceA as never, { jobRunId: null });
    const db = await m.db.getDb();
    const rows = await db.select().from(m.db.schema.courses);
    expect(rows.find((r) => r.name === "Gamalt námskeið")!.dataStatus).toBe("historical");
  });
});

describe("failed source refresh (ACC-9)", () => {
  it("keeps the last known data, marks it stale and logs a failed update", async () => {
    const db = await m.db.getDb();
    const s = m.db.schema;
    const { eq, ne } = await import("drizzle-orm");
    // make every other source inactive, point source A at an unreachable host
    await db.update(s.sources).set({ enabled: false }).where(ne(s.sources.id, sourceA.id));
    await db.update(s.sources).set({ config: { urls: ["http://127.0.0.1:9/unreachable"] } }).where(eq(s.sources.id, sourceA.id));

    const result = await m.jobs.runJob("refresh_known", "manual");
    expect(result.status).toBe("failed");
    const courses = await db.select().from(s.courses).where(eq(s.courses.sourceId, sourceA.id));
    expect(courses.length).toBeGreaterThan(0);
    expect(courses.every((c) => c.stale)).toBe(true);
    const [src] = await db.select().from(s.sources).where(eq(s.sources.id, sourceA.id));
    expect(src.status).toBe("failing");
    expect(src.consecutiveFailures).toBe(1);
    const review = await db.select().from(s.reviewItems);
    expect(review.some((r) => r.kind === "extraction_error")).toBe(true);
    const runs = await db.select().from(s.jobRuns);
    expect(runs.at(-1)!.status).toBe("failed");
  });

  it("availability job reports 'skipped' honestly when no source publishes availability", async () => {
    const r = await m.jobs.runJob("check_availability", "manual");
    expect(["skipped", "success"]).toContain(r.status);
    expect(r.message).toMatch(/not checked|No integrated source/);
  });
});

describe("planner with database data", () => {
  it("keeps registered courses, honours blocks and only uses current-season data", async () => {
    const db = await m.db.getDb();
    const s = m.db.schema;
    await m.seed.seedSources(db);
    await m.seed.seedDemo(db);
    const [hh] = await db.insert(s.households).values({ token: "t2" }).returning();
    const [child] = await db.insert(s.children).values({ householdId: hh.id, nickname: "Sóla", birthYear: 2018, area: "rvk-107" }).returning();
    await db.insert(s.preferences).values({
      childId: child.id,
      data: { interests: ["football", "arts"], avoid: [], homeArea: "rvk-107", summerStart: "2027-06-14", summerEnd: "2027-08-13", careStart: "09:00", careEnd: "16:00", budgetIsk: null, maxTravelMinutes: 40, intensity: "full", maxWeeksSameCategory: 3, includeUnknownAvailability: true },
    });
    await db.insert(s.calendarBlocks).values({ childId: child.id, title: "Spain", kind: "travel", startDate: "2027-07-05", endDate: "2027-07-16", allDay: true });
    const input = await m.load.buildOptimizerInput(child.id, { keepPlanned: false });
    const plans = m.solver.generatePlans(input!);
    expect(plans).toHaveLength(6);
    for (const p of plans) {
      for (const it of p.items) {
        expect(it.endDate < "2027-07-05" || it.startDate > "2027-07-16").toBe(true);
        expect(it.dataStatus).not.toBe("historical");
        expect(["sold_out", "closed", "cancelled", "waitlist"]).not.toContain(it.availability);
      }
      expect(p.totals.usesDemoData).toBe(p.items.some((i) => i.dataStatus === "demo"));
    }
    expect(plans.some((p) => p.items.length > 0)).toBe(true);
  });
});

describe("historical demonstration (summer 2026, real curated data)", () => {
  it("plans 2026 with real sessions, respects blocks, and keeps a simulated registration locked", async () => {
    const db = await m.db.getDb();
    const s = m.db.schema;
    const { importCuratedOffline } = await import("@/lib/jobs/run");
    const summary = await importCuratedOffline("summer-2026");
    expect(summary.rejected).toBe(0);
    expect(summary.sessions).toBeGreaterThanOrEqual(100);

    const [hh] = await db.insert(s.households).values({ token: "t-2026" }).returning();
    const [child] = await db.insert(s.children).values({ householdId: hh.id, nickname: "Demo", birthYear: 2018, area: "gardabaer", season: 2026 }).returning();
    await db.insert(s.preferences).values({
      childId: child.id,
      data: { interests: ["arts", "nature"], avoid: [], homeArea: "gardabaer", summerStart: "2026-06-08", summerEnd: "2026-08-14", careStart: "09:00", careEnd: "15:00", budgetIsk: null, maxTravelMinutes: 45, intensity: "full", maxWeeksSameCategory: 3, includeUnknownAvailability: true },
    });
    await db.insert(s.calendarBlocks).values({ childId: child.id, title: "Family trip", kind: "vacation", startDate: "2026-07-13", endDate: "2026-07-31", allDay: true });

    const input = (await m.load.buildOptimizerInput(child.id, { keepPlanned: false }))!;
    expect(input.historicalDemo).toBe(true);
    const plans = m.solver.generatePlans(input);
    const placed = plans.flatMap((p) => p.items.filter((i) => i.source === "chosen"));
    expect(placed.length).toBeGreaterThan(0);
    for (const p of plans) {
      expect(p.warnings.join(" ")).toMatch(/cannot be booked|can no longer be booked/);
      for (const it of p.items) {
        expect(it.dataStatus).toBe("historical");
        expect(it.startDate.startsWith("2026")).toBe(true);
        expect(it.endDate < "2026-07-13" || it.startDate > "2026-07-31").toBe(true);
      }
    }

    // simulate registering the first placed session → it must survive regeneration
    const chosen = plans[0].items.find((i) => i.source === "chosen")!;
    await db.insert(s.childSessions).values({ childId: child.id, sessionId: chosen.sessionId!, status: "registered", locked: true });
    const again = m.solver.generatePlans((await m.load.buildOptimizerInput(child.id, { keepPlanned: true }))!);
    for (const p of again) {
      const kept = p.items.find((i) => i.sessionId === chosen.sessionId)!;
      expect(kept.locked).toBe(true);
      expect(kept.source).toBe("fixed");
    }
  });
});

describe("registration reminders (saved activities, deadlines, alert settings)", () => {
  it("reminds families who saved or planned a session, once each, and respects switched-off alerts", async () => {
    const db = await m.db.getDb();
    const s = m.db.schema;
    const { eq } = await import("drizzle-orm");
    await m.persist.persistCourses([extracted({ externalKey: "reminder-course", name: "Áminningarnámskeið" })], sourceA as never, { jobRunId: null });
    const [course] = await db.select().from(s.courses).where(eq(s.courses.name, "Áminningarnámskeið"));
    const [sess] = await db.select().from(s.sessions).where(eq(s.sessions.courseId, course.id));
    const now = Date.now();
    await db.update(s.sessions).set({ registrationOpensAt: new Date(now + 2 * 3600_000), registrationDeadline: new Date(now + 30 * 3600_000) }).where(eq(s.sessions.id, sess.id));

    const [saver] = await db.insert(s.households).values({ token: "saver" }).returning();
    await db.insert(s.savedCourses).values({ householdId: saver.id, courseId: course.id });
    const [planner] = await db.insert(s.households).values({ token: "planner" }).returning();
    const [kid] = await db.insert(s.children).values({ householdId: planner.id, nickname: "P", birthYear: 2018 }).returning();
    await db.insert(s.childSessions).values({ childId: kid.id, sessionId: sess.id, status: "planned" });
    await db.insert(s.savedCourses).values({ householdId: planner.id, courseId: course.id }); // saved too – still one reminder
    const [quiet] = await db.insert(s.households).values({ token: "quiet", alertPrefs: { registration_opening: false } }).returning();
    await db.insert(s.savedCourses).values({ householdId: quiet.id, courseId: course.id });

    const r = await m.jobs.runJob("registration_window", "manual");
    expect(r.status).toBe("success");
    const mine = (hh: number) => db.select().from(s.notifications).where(eq(s.notifications.householdId, hh));
    expect((await mine(saver.id)).map((n) => n.kind).sort()).toEqual(["registration_deadline", "registration_opening"]);
    expect((await mine(planner.id)).map((n) => n.kind).sort()).toEqual(["registration_deadline", "registration_opening"]);
    expect((await mine(quiet.id)).map((n) => n.kind)).toEqual(["registration_deadline"]);

    // running again sends nothing new
    await m.jobs.runJob("registration_window", "manual");
    expect(await mine(saver.id)).toHaveLength(2);
  });
});

describe("registration ↔ calendar sync", () => {
  it("a confirmed session appears once, replaces clashing suggestions, survives new plans, and undo works", async () => {
    const db = await m.db.getDb();
    const s = m.db.schema;
    const { eq, and } = await import("drizzle-orm");
    const { removeClashingSuggestions } = await import("@/lib/planner/registration");
    const { loadFamilyCalendar } = await import("@/lib/planner/family");
    const { buildIcs } = await import("@/lib/calendarExport");
    const mk = (key: string, start: string, end: string, st: string | null, et: string | null, price: number | null) => ({ ...m.schema.emptySession(key), label: key, startDate: start, endDate: end, startTime: st, endTime: et, priceIsk: price, availability: "open" });
    await m.persist.persistCourses(
      [
        extracted({
          externalKey: "sync-course",
          name: "Samstillingarnámskeið",
          sessions: [mk("A", "2027-06-14", "2027-06-18", "09:00", "12:00", 10000), mk("B", "2027-06-14", "2027-06-18", "10:00", "13:00", 12000), mk("C", "2027-06-21", "2027-06-25", "09:00", "12:00", 9000), mk("D", "2027-06-28", "2027-07-02", null, null, null)],
          evidence: { ageMin: { snippet: "6–10 ára", confidence: 1 } },
        }),
      ],
      sourceA as never,
      { jobRunId: null },
    );
    const [course] = await db.select().from(s.courses).where(eq(s.courses.name, "Samstillingarnámskeið"));
    const ss = await db.select().from(s.sessions).where(eq(s.sessions.courseId, course.id));
    const id = (k: string) => ss.find((x) => x.label === k)!.id;
    const [hh] = await db.insert(s.households).values({ token: "sync" }).returning();
    const [kid] = await db.insert(s.children).values({ householdId: hh.id, nickname: "Sync", birthYear: 2019, season: 2027 }).returning();
    await db.insert(s.preferences).values({ childId: kid.id, data: { interests: [], avoid: [], homeArea: null, summerStart: "2027-06-14", summerEnd: "2027-07-02", careStart: "09:00", careEnd: "13:00", budgetIsk: null, maxTravelMinutes: null, intensity: "full", maxWeeksSameCategory: 3, includeUnknownAvailability: true } });
    await db.insert(s.childSessions).values([{ childId: kid.id, sessionId: id("A"), status: "planned" }, { childId: kid.id, sessionId: id("C"), status: "planned" }]);

    // Register B (never planned): it becomes confirmed, the clashing suggestion A goes, C stays.
    await db.insert(s.childSessions).values({ childId: kid.id, sessionId: id("B"), status: "registered", locked: true });
    expect(await removeClashingSuggestions(kid.id, id("B"))).toBe(1);
    let fam = await loadFamilyCalendar(hh.id, 2027);
    let items = fam.children[0].items;
    expect(items.map((i) => `${i.sessionId}:${i.status}`).sort()).toEqual([`${id("B")}:registered`, `${id("C")}:planned`].sort());
    expect(fam.children[0].costs).toMatchObject({ confirmedIsk: 12000, estimatedIsk: 21000, estimatedUnknown: 0 });

    // New plans never touch the confirmed session.
    const plans = m.solver.generatePlans((await m.load.buildOptimizerInput(kid.id, { keepPlanned: false }))!);
    for (const p of plans) expect(p.items.find((i) => i.sessionId === id("B"))).toMatchObject({ locked: true, source: "fixed" });

    // A registered session without hours can't be drawn, but doesn't break anything.
    await db.insert(s.childSessions).values({ childId: kid.id, sessionId: id("D"), status: "registered", locked: true });
    expect(await removeClashingSuggestions(kid.id, id("D"))).toBe(0);

    // Export contains the confirmed, drawable session only.
    fam = await loadFamilyCalendar(hh.id, 2027);
    const ics = buildIcs(fam.children[0].items.filter((i) => i.status === "registered").map((i) => ({ uid: i.key, title: i.title, startDate: i.startDate, endDate: i.endDate, startTime: i.startTime, endTime: i.endTime, weekdays: i.weekdays })), "t");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);

    // Two confirmed overlaps are flagged, never removed.
    await db.insert(s.childSessions).values({ childId: kid.id, sessionId: id("A"), status: "registered", locked: true });
    fam = await loadFamilyCalendar(hh.id, 2027);
    items = fam.children[0].items;
    expect(items.filter((i) => i.status === "registered" && i.conflict).map((i) => i.sessionId).sort()).toEqual([id("A"), id("B")].sort());

    // Undo B → back to a suggestion; confirmed cost drops.
    await db.update(s.childSessions).set({ status: "planned", locked: false }).where(and(eq(s.childSessions.childId, kid.id), eq(s.childSessions.sessionId, id("B"))));
    fam = await loadFamilyCalendar(hh.id, 2027);
    expect(fam.children[0].costs.confirmedIsk).toBe(10000);
    expect(fam.children[0].items.filter((i) => i.sessionId === id("B"))).toHaveLength(1);
  });
});
