"use server";
/**
 * Parent-facing Server Actions. Every action re-checks that the child belongs to the caller's
 * household (Server Actions are public POST endpoints).
 */
import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { config } from "@/lib/config";
import { ensureHousehold, getHousehold, getOwnChild } from "@/lib/session";
import { PreferencesSchema, defaultSummerWindow, type Preferences } from "@/lib/domain/preferences";
import { allowedSeasons, getSeasonMode, SEASON_COOKIE } from "@/lib/season";
import { cookies, headers } from "next/headers";
import { isArea } from "@/lib/domain/areas";
import { BLOCK_KINDS, type PersonalStatus } from "@/lib/domain/status";
import { isValidDate, isValidTime, toMinutes } from "@/lib/domain/dates";
import { interpretPreferences, type Interpretation } from "@/lib/ai/interpret";
import { buildOptimizerInput, loadPreferences } from "@/lib/planner/load";
import { STRATEGY_ORDER, findWeekAlternatives, generatePlans } from "@/lib/optimizer/solver";
import type { PlanItem, PlanResult, StrategyKey } from "@/lib/optimizer/types";
import { addDays, mondayOf } from "@/lib/domain/dates";
import { interestsFromGroups, isGroup, type GroupKey } from "@/lib/domain/groups";
import { ALERT_TYPES } from "@/lib/notifications";
import { englishName } from "@/i18n/sourceText";
import { runJob } from "@/lib/jobs/run";
import { openReview } from "@/lib/ingestion/persist";
import { removeClashingSuggestions } from "@/lib/planner/registration";

export type ActionState = { ok: boolean; message?: string; errors?: Record<string, string> } | null;

function str(fd: FormData, k: string): string {
  return String(fd.get(k) ?? "").trim();
}

// ------------------------------------------------------------------ season mode

export async function setSeason(fd: FormData) {
  const season = Number(fd.get("season"));
  if (!allowedSeasons().includes(season)) return;
  (await cookies()).set(SEASON_COOKIE, String(season), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  // Every page depends on the season – drop cached renders so the switch takes effect everywhere.
  revalidatePath("/", "layout");
  // Stay on the current page. A child's planner belongs to one season, so planner pages go to the
  // family calendar of the chosen season and course pages to the activity list.
  const next = String(fd.get("next") ?? "");
  let back = "/";
  try {
    const ref = new URL(next.startsWith("/") ? next : ((await headers()).get("referer") ?? "/"), "http://x");
    back = ref.pathname + (ref.pathname === "/courses" ? ref.search : "");
  } catch {}
  if (/^\/(children|summer|plan)/.test(back)) back = "/summer";
  if (/^\/courses\/\d/.test(back)) back = "/courses";
  redirect(back);
}

// ------------------------------------------------------------------ children

export async function createChild(_: ActionState, fd: FormData): Promise<ActionState> {
  const nickname = str(fd, "nickname");
  const birthYear = Number(str(fd, "birthYear"));
  const area = str(fd, "area");
  const errors: Record<string, string> = {};
  if (!nickname || nickname.length > 30) errors.nickname = "Enter a nickname or initial (max 30 characters).";
  const { season } = await getSeasonMode();
  if (!Number.isInteger(birthYear) || birthYear < season - 17 || birthYear > season - 3) errors.birthYear = `Enter a birth year for a child aged 3–17 in ${season}.`;
  if (area && !isArea(area)) errors.area = "Choose an area from the list.";
  if (Object.keys(errors).length) return { ok: false, errors };
  const hh = await ensureHousehold();
  const db = await getDb();
  const [child] = await db
    .insert(schema.children)
    .values({ householdId: hh.id, nickname, birthYear, area: area || null, season })
    .returning();
  const prefs = PreferencesSchema.parse({ ...defaultSummerWindow(season), homeArea: area || null });
  await db.insert(schema.preferences).values({ childId: child.id, data: prefs });
  redirect(`/children/${child.id}`);
}

export async function deleteChild(fd: FormData) {
  const own = await getOwnChild(Number(fd.get("childId")));
  if (!own) return;
  const db = await getDb();
  await db.delete(schema.children).where(eq(schema.children.id, own.child.id));
  redirect("/summer");
}

// ------------------------------------------------------------------ preferences

export async function savePreferences(_: ActionState, fd: FormData): Promise<ActionState> {
  const own = await getOwnChild(Number(fd.get("childId")));
  if (!own) return { ok: false, message: "Not allowed." };
  let raw: unknown;
  try {
    raw = JSON.parse(String(fd.get("prefs") ?? "{}"));
  } catch {
    return { ok: false, message: "Invalid form data." };
  }
  const parsed = PreferencesSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, message: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const p = parsed.data;
  if (p.summerEnd < p.summerStart) return { ok: false, message: "Summer end must be after summer start." };
  if (toMinutes(p.careEnd) <= toMinutes(p.careStart)) return { ok: false, message: "Childcare end time must be after start time." };

  const db = await getDb();
  const freeText = str(fd, "freeText") || null;
  const interpretedBy = str(fd, "interpretedBy") || null;
  if (p.summerStart.slice(0, 4) !== String(own.child.season) || p.summerEnd.slice(0, 4) !== String(own.child.season))
    return { ok: false, message: `This planner is for summer ${own.child.season}; choose holiday dates in ${own.child.season}.` };
  await db
    .insert(schema.preferences)
    .values({ childId: own.child.id, data: p, freeText, interpretedBy, updatedAt: new Date() })
    .onConflictDoUpdate({ target: schema.preferences.childId, set: { data: p, freeText, interpretedBy, updatedAt: new Date() } });
  if (p.homeArea && p.homeArea !== own.child.area) await db.update(schema.children).set({ area: p.homeArea }).where(eq(schema.children.id, own.child.id));

  // Blocked periods suggested by the interpreter and accepted by the parent
  const blocks = JSON.parse(String(fd.get("acceptedBlocks") ?? "[]")) as { title: string; kind: string; startDate: string; endDate: string }[];
  for (const b of blocks) {
    if (!isValidDate(b.startDate) || !isValidDate(b.endDate) || b.endDate < b.startDate || !(b.kind in BLOCK_KINDS)) continue;
    await db.insert(schema.calendarBlocks).values({ childId: own.child.id, title: b.title.slice(0, 80), kind: b.kind, startDate: b.startDate, endDate: b.endDate, allDay: true, countsAsCovered: b.kind === "childcare_arranged" });
  }
  revalidatePath(`/children/${own.child.id}`);
  revalidatePath("/summer");
  return { ok: true, message: blocks.length ? `Preferences saved and ${blocks.length} blocked period(s) added.` : "Preferences saved." };
}

export async function interpretAction(childId: number, text: string): Promise<Interpretation | { error: string }> {
  const own = await getOwnChild(childId);
  if (!own) return { error: "Not allowed." };
  if (!text.trim()) return { error: "Write a short description first." };
  if (text.length > 4000) return { error: "Please keep the description under 4,000 characters." };
  return interpretPreferences(text, own.child.season);
}

// ------------------------------------------------------------------ calendar: blocks & manual activities

export async function addBlock(_: ActionState, fd: FormData): Promise<ActionState> {
  // One or more children ("childIds"), e.g. a family trip for everyone.
  const ids = [...fd.getAll("childIds"), fd.get("childId")].filter(Boolean).map(Number);
  const owned = (await Promise.all([...new Set(ids)].map((id) => getOwnChild(id)))).filter((x): x is NonNullable<typeof x> => !!x);
  if (!owned.length) return { ok: false, message: "Choose at least one child." };
  const kind = str(fd, "kind") || "vacation";
  const title = str(fd, "title") || BLOCK_KINDS[kind as keyof typeof BLOCK_KINDS] || "Blocked";
  const startDate = str(fd, "startDate");
  const endDate = str(fd, "endDate") || startDate;
  const allDay = fd.get("partial") !== "on";
  const startTime = str(fd, "startTime");
  const endTime = str(fd, "endTime");
  if (!(kind in BLOCK_KINDS)) return { ok: false, message: "Choose a type." };
  if (!isValidDate(startDate) || !isValidDate(endDate) || endDate < startDate) return { ok: false, message: "Choose a start and end date (the end can't be before the start)." };
  if (!allDay && (!isValidTime(startTime) || !isValidTime(endTime) || toMinutes(endTime) <= toMinutes(startTime)))
    return { ok: false, message: "Enter a valid time range for a part-day block." };
  const db = await getDb();
  let removed = 0;
  for (const own of owned) {
    if (startDate.slice(0, 4) !== String(own.child.season)) return { ok: false, message: `Choose dates in summer ${own.child.season}.` };
    await db.insert(schema.calendarBlocks).values({
      childId: own.child.id,
      title: title.slice(0, 80),
      kind,
      startDate,
      endDate,
      allDay,
      startTime: allDay ? null : startTime,
      endTime: allDay ? null : endTime,
      countsAsCovered: kind === "childcare_arranged",
    });
    // Suggestions (not confirmed registrations) that clash with a whole-day block are removed.
    if (allDay) {
      const clashing = await db
        .select({ id: schema.childSessions.id })
        .from(schema.childSessions)
        .innerJoin(schema.sessions, eq(schema.sessions.id, schema.childSessions.sessionId))
        .where(
          and(
            eq(schema.childSessions.childId, own.child.id),
            eq(schema.childSessions.status, "planned"),
            lte(schema.sessions.startDate, endDate),
            gte(schema.sessions.endDate, startDate),
          ),
        );
      if (clashing.length) await db.delete(schema.childSessions).where(inArray(schema.childSessions.id, clashing.map((c) => c.id)));
      removed += clashing.length;
    }
    revalidatePath(`/children/${own.child.id}`);
  }
  revalidatePath("/summer");
  const where = owned.length > 1 ? `Added to ${owned.length} calendars.` : "Added to the calendar.";
  return { ok: true, message: removed ? `${where} ${removed} clashing suggestion${removed === 1 ? " was" : "s were"} removed.` : where };
}

export async function deleteBlock(fd: FormData) {
  const own = await getOwnChild(Number(fd.get("childId")));
  if (!own) return;
  const db = await getDb();
  await db.delete(schema.calendarBlocks).where(and(eq(schema.calendarBlocks.id, Number(fd.get("id"))), eq(schema.calendarBlocks.childId, own.child.id)));
  revalidatePath(`/children/${own.child.id}`);
  revalidatePath("/summer");
}

export async function addManualActivity(_: ActionState, fd: FormData): Promise<ActionState> {
  const own = await getOwnChild(Number(fd.get("childId")));
  if (!own) return { ok: false, message: "Not allowed." };
  const title = str(fd, "title");
  const startDate = str(fd, "startDate");
  const endDate = str(fd, "endDate") || startDate;
  const startTime = str(fd, "startTime");
  const endTime = str(fd, "endTime");
  const status = str(fd, "status") === "planned" ? "planned" : "registered";
  const price = str(fd, "price");
  if (!title) return { ok: false, message: "Enter a name." };
  if (!isValidDate(startDate) || !isValidDate(endDate) || endDate < startDate) return { ok: false, message: "Enter a valid date range." };
  if (!isValidTime(startTime) || !isValidTime(endTime) || toMinutes(endTime) <= toMinutes(startTime)) return { ok: false, message: "Enter valid daily times." };
  const weekdays = fd.getAll("weekdays").map(Number).filter((n) => n >= 1 && n <= 7);
  const db = await getDb();
  await db.insert(schema.manualActivities).values({
    childId: own.child.id,
    title: title.slice(0, 120),
    provider: str(fd, "provider") || null,
    location: str(fd, "location") || null,
    startDate,
    endDate,
    weekdays: weekdays.length ? weekdays : null,
    startTime,
    endTime,
    priceIsk: price ? Math.max(0, Math.round(Number(price))) || null : null,
    status,
  });
  revalidatePath(`/children/${own.child.id}`);
  revalidatePath("/summer");
  return { ok: true, message: status === "registered" ? "Added and locked in the calendar." : "Added as planned." };
}

export async function deleteManualActivity(fd: FormData) {
  const own = await getOwnChild(Number(fd.get("childId")));
  if (!own) return;
  const db = await getDb();
  await db.delete(schema.manualActivities).where(and(eq(schema.manualActivities.id, Number(fd.get("id"))), eq(schema.manualActivities.childId, own.child.id)));
  revalidatePath(`/children/${own.child.id}`);
  revalidatePath("/summer");
}

// ------------------------------------------------------------------ personal session status (REG-4..6)

async function snapshotSession(sessionId: number) {
  const db = await getDb();
  const [s] = await db.select().from(schema.sessions).where(eq(schema.sessions.id, sessionId));
  return s
    ? { startDate: s.startDate, endDate: s.endDate, startTime: s.startTime, endTime: s.endTime, priceIsk: s.priceIsk, availability: s.availability }
    : null;
}

export async function setSessionStatus(childId: number, sessionId: number, status: PersonalStatus | "remove"): Promise<ActionState> {
  const own = await getOwnChild(childId);
  if (!own) return { ok: false, message: "Not allowed." };
  const db = await getDb();
  if (status === "remove") {
    await db.delete(schema.childSessions).where(and(eq(schema.childSessions.childId, childId), eq(schema.childSessions.sessionId, sessionId)));
  } else {
    const snap = await snapshotSession(sessionId);
    if (!snap) return { ok: false, message: "Session not found." };
    // A planner belongs to one summer: historical listings only in that season's demonstration,
    // current listings only in the upcoming season.
    const [row] = await db
      .select({ season: schema.courses.season, status: schema.courses.dataStatus })
      .from(schema.sessions)
      .innerJoin(schema.courses, eq(schema.courses.id, schema.sessions.courseId))
      .where(eq(schema.sessions.id, sessionId));
    const childHistorical = own.child.season < config.planningSeason;
    if (row && (row.status === "historical") !== childHistorical) return { ok: false, message: `This course is not part of ${own.child.nickname}’s summer ${own.child.season} planner.` };
    if (row && childHistorical && row.season !== own.child.season) return { ok: false, message: `This course is from another summer.` };
    const locked = status === "registered";
    await db
      .insert(schema.childSessions)
      .values({ childId, sessionId, status, locked, snapshot: snap })
      .onConflictDoUpdate({
        target: [schema.childSessions.childId, schema.childSessions.sessionId],
        set: { status, locked, snapshot: snap, updatedAt: new Date() },
      });
    if (status === "registered") {
      const removed = await removeClashingSuggestions(childId, sessionId);
      if (!snap.startDate || !snap.endDate || !snap.startTime || !snap.endTime) {
        refreshPlannerPaths(childId);
        return { ok: true, message: "Marked as registered. The provider hasn’t published the dates or hours, so it can’t be shown in the calendar yet." };
      }
      if (removed) {
        refreshPlannerPaths(childId);
        const sim = own.child.season < config.planningSeason ? "Registered (demo)" : "Registered";
        return { ok: true, message: `${sim} and locked in ${own.child.nickname}’s calendar. ${removed} suggestion${removed === 1 ? "" : "s"} at the same time ${removed === 1 ? "was" : "were"} removed.` };
      }
    }
  }
  refreshPlannerPaths(childId);
  const simulated = own.child.season < config.planningSeason;
  const msg: Record<string, string> = {
    registered: simulated ? `Registered (demo) and locked in ${own.child.nickname}’s calendar.` : `Registered and locked in ${own.child.nickname}’s calendar.`,
    waitlisted: "Marked as waitlisted. We'll notify you if a spot is reported available.",
    planned: "Added to the plan.",
    interested: "Saved as interested.",
    not_interested: "Hidden from future plans.",
    remove: "Removed.",
  };
  return { ok: true, message: msg[status] };
}

function refreshPlannerPaths(childId: number) {
  revalidatePath(`/children/${childId}`);
  revalidatePath("/summer", "layout");
  revalidatePath(`/courses`, "layout");
  revalidatePath("/saved");
}

export async function setSessionStatusForm(fd: FormData) {
  await setSessionStatus(Number(fd.get("childId")), Number(fd.get("sessionId")), String(fd.get("status")) as PersonalStatus | "remove");
}

/** Clicking "Register" only records the click – it never marks a registration. REG-4 */
export async function recordRegistrationClick(childId: number | null, sessionId: number) {
  if (!childId) return;
  const own = await getOwnChild(childId);
  if (!own) return;
  const db = await getDb();
  await db
    .update(schema.childSessions)
    .set({ registrationLinkClickedAt: new Date() })
    .where(and(eq(schema.childSessions.childId, childId), eq(schema.childSessions.sessionId, sessionId)));
}

// ------------------------------------------------------------------ plans (PLAN-4..8)

/** Store a batch of the six strategy plans for a child. */
async function storePlans(childId: number, mode: "fresh" | "gaps"): Promise<PlanResult[] | null> {
  const input = await buildOptimizerInput(childId, { keepPlanned: mode === "gaps" });
  if (!input) return null;
  const results = generatePlans(input);
  const db = await getDb();
  const batchId = `${Date.now()}-${mode}`;
  await db.insert(schema.plans).values(results.map((r) => ({ childId, batchId, strategy: r.strategy, result: r as unknown as Record<string, unknown> })));
  return results;
}

/** Chosen sessions of a plan become "planned" (suggested). Registered items are never touched (REG-6). */
async function applyItems(childId: number, items: { source: string; sessionId: number | null }[], replacePlanned: boolean): Promise<number> {
  const db = await getDb();
  const chosen = items.filter((i) => i.source === "chosen" && i.sessionId);
  if (replacePlanned) await db.delete(schema.childSessions).where(and(eq(schema.childSessions.childId, childId), eq(schema.childSessions.status, "planned")));
  for (const it of chosen) {
    const snap = await snapshotSession(it.sessionId!);
    await db
      .insert(schema.childSessions)
      .values({ childId, sessionId: it.sessionId!, status: "planned", snapshot: snap })
      .onConflictDoNothing({ target: [schema.childSessions.childId, schema.childSessions.sessionId] });
  }
  return chosen.length;
}

export async function generatePlansAction(fd: FormData) {
  const own = await getOwnChild(Number(fd.get("childId")));
  if (!own) return;
  const mode = String(fd.get("mode") ?? "fresh") === "gaps" ? "gaps" : "fresh";
  await storePlans(own.child.id, mode);
  revalidatePath("/summer", "layout");
  redirect(`/summer/options?child=${own.child.id}`);
}

/** Apply a plan: its suggestions replace the current (unconfirmed) suggestions. Confirmed registrations stay. */
export async function applyPlanAction(fd: FormData) {
  const own = await getOwnChild(Number(fd.get("childId")));
  if (!own) return;
  const db = await getDb();
  let items: { source: string; sessionId: number | null }[] = [];
  const strategy = String(fd.get("strategy") ?? "");
  if ((STRATEGY_ORDER as string[]).includes(strategy)) {
    // Rebuild the plan the parent was looking at (deterministic) from the current calendar.
    const input = await buildOptimizerInput(own.child.id, { keepPlanned: false });
    if (!input) return;
    const [plan] = generatePlans(input, [strategy as StrategyKey]);
    await db.insert(schema.plans).values({ childId: own.child.id, batchId: `${Date.now()}-applied`, strategy, result: plan as unknown as Record<string, unknown> });
    items = plan.items;
  } else {
    const [plan] = await db.select().from(schema.plans).where(and(eq(schema.plans.id, Number(fd.get("planId"))), eq(schema.plans.childId, own.child.id)));
    if (!plan) return;
    items = (plan.result as { items?: { source: string; sessionId: number | null }[] }).items ?? [];
  }
  const n = await applyItems(own.child.id, items, fd.get("replacePlanned") !== "off");
  revalidatePath("/summer", "layout");
  revalidatePath(`/children/${own.child.id}`);
  redirect(`/summer?child=${own.child.id}&applied=${n}`);
}

/**
 * "Fill empty weeks": keep everything already in the calendar (confirmed and suggested) and add
 * the balanced plan's new suggestions for the remaining gaps, for one child or the whole family.
 */
export async function fillGapsAction(childIds: number[]): Promise<{ ok: boolean; message: string }> {
  let added = 0;
  for (const id of childIds) {
    const own = await getOwnChild(id);
    if (!own) continue;
    const plans = await storePlans(own.child.id, "gaps");
    const balanced = plans?.find((p) => p.strategy === "balanced");
    if (balanced) added += await applyItems(own.child.id, balanced.items, false);
  }
  revalidatePath("/summer", "layout");
  refresh();
  return {
    ok: true,
    message: added ? `Added ${added} suggestion${added === 1 ? "" : "s"}. Your confirmed activities were not changed.` : "No more activities fit the open weeks with your current preferences.",
  };
}

export type AlternativeView = {
  sessionId: number;
  courseId: number;
  title: string;
  subtitle: string | null;
  provider: string | null;
  category: string | null;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  priceIsk: number | null;
  travelMinutes: number | null;
  interestMatch: boolean;
  coversPct: number;
};

/** Activities that fit one week for a child (optionally replacing one suggested session). */
export async function weekAlternatives(childId: number, weekStart: string, replaceSessionId?: number | null): Promise<AlternativeView[] | { error: string }> {
  const own = await getOwnChild(childId);
  if (!own) return { error: "Not allowed." };
  if (!isValidDate(weekStart)) return { error: "Invalid week." };
  const input = await buildOptimizerInput(own.child.id, { keepPlanned: true });
  if (!input) return { error: "Not found." };
  const alts = findWeekAlternatives(input, mondayOf(weekStart), { replaceKey: replaceSessionId ? `session:${replaceSessionId}` : null, limit: 8 });
  const db = await getDb();
  const ids = alts.map((a) => a.item.courseId!).filter(Boolean);
  const names = ids.length ? await db.select({ id: schema.courses.id, name: schema.courses.name, nameEn: schema.courses.nameEn }).from(schema.courses).where(inArray(schema.courses.id, ids)) : [];
  return alts.map(({ item, interestMatch, coversPct }: { item: PlanItem; interestMatch: boolean; coversPct: number }) => {
    const n = names.find((x) => x.id === item.courseId);
    return {
      sessionId: item.sessionId!,
      courseId: item.courseId!,
      title: item.title,
      subtitle: n ? englishName(n) : null,
      provider: item.provider,
      category: item.category,
      startDate: item.startDate,
      endDate: item.endDate,
      startTime: item.startTime,
      endTime: item.endTime,
      priceIsk: item.priceIsk,
      travelMinutes: item.travelMinutes,
      interestMatch,
      coversPct,
    };
  });
}

export type SuggestionView = AlternativeView & { week: string; lat: number | null; lng: number | null; venue: string | null };

/**
 * Suggerimenti per le settimane ancora aperte di un figlio (lista + mappa nella vista per figlio).
 * Riusa lo stesso filtro dell'ottimizzatore di weekAlternatives: età, orari, viaggi, distanza.
 */
export async function childSuggestions(
  childId: number,
  weeks: string[],
): Promise<{ home: { lat: number; lng: number } | null; items: SuggestionView[] } | { error: string }> {
  const own = await getOwnChild(childId);
  if (!own) return { error: "Not allowed." };
  const mondays = [...new Set(weeks.filter(isValidDate).map((w) => mondayOf(w)))].sort().slice(0, 8);
  const input = await buildOptimizerInput(own.child.id, { keepPlanned: true });
  if (!input) return { error: "Not found." };
  const picked: { item: PlanItem; interestMatch: boolean; coversPct: number; week: string }[] = [];
  const seen = new Set<number>();
  for (const w of mondays) {
    for (const a of findWeekAlternatives(input, w, { limit: 4 })) {
      if (!a.item.sessionId || seen.has(a.item.sessionId)) continue;
      seen.add(a.item.sessionId);
      picked.push({ ...a, week: w });
    }
  }
  const db = await getDb();
  const ids = [...new Set(picked.map((p) => p.item.courseId!).filter(Boolean))];
  const names = ids.length ? await db.select({ id: schema.courses.id, name: schema.courses.name, nameEn: schema.courses.nameEn }).from(schema.courses).where(inArray(schema.courses.id, ids)) : [];
  const loc = new Map(input.candidates.map((c) => [c.sessionId, c.location]));
  return {
    home: input.child.home,
    items: picked.map(({ item, interestMatch, coversPct, week }) => {
      const n = names.find((x) => x.id === item.courseId);
      const l = loc.get(item.sessionId!) ?? null;
      return {
        sessionId: item.sessionId!,
        courseId: item.courseId!,
        title: item.title,
        subtitle: n ? englishName(n) : null,
        provider: item.provider,
        category: item.category,
        startDate: item.startDate,
        endDate: item.endDate,
        startTime: item.startTime,
        endTime: item.endTime,
        priceIsk: item.priceIsk,
        travelMinutes: item.travelMinutes,
        interestMatch,
        coversPct,
        week,
        lat: l?.lat ?? null,
        lng: l?.lng ?? null,
        venue: l?.label ?? null,
      };
    }),
  };
}

/** Add a session as a suggestion, optionally replacing another suggested (not confirmed) one. */
export async function addToPlan(childId: number, sessionId: number, replaceSessionId?: number | null): Promise<ActionState> {
  const own = await getOwnChild(childId);
  if (!own) return { ok: false, message: "Not allowed." };
  const db = await getDb();
  if (replaceSessionId) {
    const [old] = await db.select().from(schema.childSessions).where(and(eq(schema.childSessions.childId, childId), eq(schema.childSessions.sessionId, replaceSessionId)));
    if (old?.status === "registered") return { ok: false, message: "Confirmed registrations can't be replaced. Unlock it first." };
    if (old) await db.delete(schema.childSessions).where(eq(schema.childSessions.id, old.id));
  }
  const r = await setSessionStatus(childId, sessionId, "planned");
  refresh();
  return r?.ok ? { ok: true, message: replaceSessionId ? "Replaced." : `Added to ${own.child.nickname}’s summer.` } : r;
}

/** Remove a suggestion; it won't be suggested again (the parent can still add it from the activity page). */
export async function removeSuggestion(childId: number, sessionId: number): Promise<ActionState> {
  const own = await getOwnChild(childId);
  if (!own) return { ok: false, message: "Not allowed." };
  const db = await getDb();
  const [row] = await db.select().from(schema.childSessions).where(and(eq(schema.childSessions.childId, childId), eq(schema.childSessions.sessionId, sessionId)));
  if (row?.status === "registered") return { ok: false, message: "This one is confirmed. Unlock it before removing it." };
  await setSessionStatus(childId, sessionId, "not_interested");
  refresh();
  return { ok: true, message: "Removed. We won’t suggest it again." };
}

/** Confirmed → back to suggested (e.g. marked by mistake). */
export async function unlockRegistration(childId: number, sessionId: number): Promise<ActionState> {
  const r = await setSessionStatus(childId, sessionId, "planned");
  refresh();
  return r?.ok ? { ok: true, message: "Unlocked. It’s a suggestion again." } : r;
}

export async function confirmRegistration(childId: number, sessionId: number): Promise<ActionState> {
  const r = await setSessionStatus(childId, sessionId, "registered");
  refresh();
  return r;
}

// ------------------------------------------------------------------ onboarding wizard

export type WizardPayload = {
  children: { name: string; birthYear: number; groups: string[] }[];
  area: string | null;
  maxTravelMinutes: number | null;
  summerStart: string;
  summerEnd: string;
  careStart: string;
  careEnd: string;
  /** Mondays of weeks when no activities are needed */
  offWeeks: string[];
  trips: { title: string; startDate: string; endDate: string }[];
  budgetIsk: number | null;
};

export async function createFamilyPlan(payload: WizardPayload): Promise<{ ok: false; message: string } | never> {
  const { season } = await getSeasonMode();
  const kids = (payload.children ?? []).map((c) => ({ name: String(c.name ?? "").trim().slice(0, 30), birthYear: Number(c.birthYear), groups: (c.groups ?? []).filter(isGroup) as GroupKey[] }));
  if (!kids.length) return { ok: false, message: "Add at least one child." };
  for (const k of kids) {
    if (!k.name) return { ok: false, message: "Every child needs a name or nickname." };
    if (!Number.isInteger(k.birthYear) || k.birthYear < season - 17 || k.birthYear > season - 3) return { ok: false, message: `${k.name}: choose a birth year for a child aged 3–17 in ${season}.` };
  }
  if (payload.area && !isArea(payload.area)) return { ok: false, message: "Choose an area from the list." };
  const prefsBase = {
    homeArea: payload.area || null,
    summerStart: payload.summerStart,
    summerEnd: payload.summerEnd,
    careStart: payload.careStart,
    careEnd: payload.careEnd,
    budgetIsk: payload.budgetIsk && payload.budgetIsk > 0 ? Math.round(payload.budgetIsk) : null,
    maxTravelMinutes: payload.maxTravelMinutes && payload.maxTravelMinutes > 0 ? Math.round(payload.maxTravelMinutes) : null,
  };
  if (!isValidDate(prefsBase.summerStart) || !isValidDate(prefsBase.summerEnd) || prefsBase.summerEnd < prefsBase.summerStart) return { ok: false, message: "Check the summer holiday dates." };
  if (prefsBase.summerStart.slice(0, 4) !== String(season) || prefsBase.summerEnd.slice(0, 4) !== String(season)) return { ok: false, message: `Choose holiday dates in summer ${season}.` };
  if (!isValidTime(prefsBase.careStart) || !isValidTime(prefsBase.careEnd) || toMinutes(prefsBase.careEnd) <= toMinutes(prefsBase.careStart)) return { ok: false, message: "Check the daily hours." };
  const trips = (payload.trips ?? []).filter((t) => isValidDate(t.startDate) && isValidDate(t.endDate) && t.endDate >= t.startDate && t.startDate.startsWith(String(season)));
  const offWeeks = (payload.offWeeks ?? []).filter(isValidDate).map(mondayOf);

  const hh = await ensureHousehold();
  const db = await getDb();
  let firstId = 0;
  for (const k of kids) {
    const [child] = await db.insert(schema.children).values({ householdId: hh.id, nickname: k.name, birthYear: k.birthYear, area: prefsBase.homeArea, season }).returning();
    firstId ||= child.id;
    const prefs = PreferencesSchema.parse({ ...prefsBase, interests: interestsFromGroups(k.groups.length ? k.groups : []) });
    await db.insert(schema.preferences).values({ childId: child.id, data: prefs });
    for (const t of trips)
      await db.insert(schema.calendarBlocks).values({ childId: child.id, title: (t.title || "Family vacation").slice(0, 80), kind: "vacation", startDate: t.startDate, endDate: t.endDate, allDay: true });
    for (const w of offWeeks)
      await db.insert(schema.calendarBlocks).values({ childId: child.id, title: "No activities needed", kind: "no_activities", startDate: w, endDate: addDays(w, 4), allDay: true });
    const plans = await storePlans(child.id, "fresh");
    const balanced = plans?.find((p) => p.strategy === "balanced");
    if (balanced) await applyItems(child.id, balanced.items, false);
  }
  revalidatePath("/", "layout");
  redirect(kids.length > 1 ? "/summer?welcome=1" : `/summer?child=${firstId}&welcome=1`);
}

/** Add one more child, copying the family settings (area, dates, hours, trips) from a sibling. */
export async function addChildToFamily(payload: { name: string; birthYear: number; groups: string[] }): Promise<{ ok: false; message: string } | never> {
  const { season } = await getSeasonMode();
  const hh = await getHousehold();
  const db = await getDb();
  const siblings = hh ? await db.select().from(schema.children).where(and(eq(schema.children.householdId, hh.id), eq(schema.children.season, season))) : [];
  const sibling = siblings[0];
  if (!sibling) return { ok: false, message: "Start a plan first." };
  const name = String(payload.name ?? "").trim().slice(0, 30);
  const birthYear = Number(payload.birthYear);
  if (!name) return { ok: false, message: "Enter a name or nickname." };
  if (!Number.isInteger(birthYear) || birthYear < season - 17 || birthYear > season - 3) return { ok: false, message: `Choose a birth year for a child aged 3–17 in ${season}.` };
  const sibPrefs = await loadPreferences(db, sibling.id, season);
  const [child] = await db.insert(schema.children).values({ householdId: sibling.householdId, nickname: name, birthYear, area: sibling.area, season }).returning();
  const groups = (payload.groups ?? []).filter(isGroup) as GroupKey[];
  await db.insert(schema.preferences).values({ childId: child.id, data: { ...sibPrefs, interests: interestsFromGroups(groups), avoid: [] } });
  const familyBlocks = (await db.select().from(schema.calendarBlocks).where(eq(schema.calendarBlocks.childId, sibling.id))).filter((b) => ["vacation", "travel", "no_activities", "grandparents"].includes(b.kind));
  for (const b of familyBlocks) {
    await db.insert(schema.calendarBlocks).values({ title: b.title, kind: b.kind, startDate: b.startDate, endDate: b.endDate, allDay: b.allDay, startTime: b.startTime, endTime: b.endTime, countsAsCovered: b.countsAsCovered, childId: child.id });
  }
  const plans = await storePlans(child.id, "fresh");
  const balanced = plans?.find((p) => p.strategy === "balanced");
  if (balanced) await applyItems(child.id, balanced.items, false);
  revalidatePath("/", "layout");
  redirect(`/summer?child=${child.id}&welcome=1`);
}

export async function updateChild(_: ActionState, fd: FormData): Promise<ActionState> {
  const own = await getOwnChild(Number(fd.get("childId")));
  if (!own) return { ok: false, message: "Not allowed." };
  const nickname = str(fd, "nickname");
  const birthYear = Number(str(fd, "birthYear"));
  const season = own.child.season;
  if (!nickname || nickname.length > 30) return { ok: false, message: "Enter a name or nickname (max 30 characters)." };
  if (!Number.isInteger(birthYear) || birthYear < season - 17 || birthYear > season - 3) return { ok: false, message: `Choose a birth year for a child aged 3–17 in ${season}.` };
  const db = await getDb();
  await db.update(schema.children).set({ nickname, birthYear }).where(eq(schema.children.id, own.child.id));
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}

export type ChildProfilePayload = {
  childId: number;
  nickname: string;
  birthYear: number;
  groups: string[];
  homeArea: string | null;
  maxTravelMinutes: number | null;
  summerStart: string;
  summerEnd: string;
  careStart: string;
  careEnd: string;
  budgetIsk: number | null;
  /** Replace current suggestions with a new plan (confirmed activities and time away are kept) */
  refreshSuggestions: boolean;
};

/** Edit a child's profile and preferences from the calendar's side panel. */
export async function saveChildProfile(p: ChildProfilePayload): Promise<ActionState> {
  const own = await getOwnChild(Number(p.childId));
  if (!own) return { ok: false, message: "Not allowed." };
  const season = own.child.season;
  const nickname = String(p.nickname ?? "").trim().slice(0, 30);
  const birthYear = Number(p.birthYear);
  if (!nickname) return { ok: false, message: "Enter a name or nickname." };
  if (!Number.isInteger(birthYear) || birthYear < season - 17 || birthYear > season - 3) return { ok: false, message: `Choose a birth year for a child aged 3–17 in ${season}.` };
  if (p.homeArea && !isArea(p.homeArea)) return { ok: false, message: "Choose an area from the list." };
  if (!isValidDate(p.summerStart) || !isValidDate(p.summerEnd) || p.summerEnd < p.summerStart) return { ok: false, message: "The summer holiday must end after it starts." };
  if (p.summerStart.slice(0, 4) !== String(season) || p.summerEnd.slice(0, 4) !== String(season)) return { ok: false, message: `Choose holiday dates in summer ${season}.` };
  if (!isValidTime(p.careStart) || !isValidTime(p.careEnd) || toMinutes(p.careEnd) <= toMinutes(p.careStart)) return { ok: false, message: "The end time must be after the start time." };
  const db = await getDb();
  const prev = await loadPreferences(db, own.child.id, season);
  // Keep fine-tuned interests inside groups that stay selected; add whole groups that were switched on.
  const groups = (p.groups ?? []).filter(isGroup) as GroupKey[];
  const keep = prev.interests.filter((c) => groups.some((g) => interestsFromGroups([g]).includes(c as never)));
  const added = groups.filter((g) => !interestsFromGroups([g]).some((c) => prev.interests.includes(c))).flatMap((g) => interestsFromGroups([g]));
  const prefs = PreferencesSchema.parse({
    ...prev,
    interests: [...new Set([...keep, ...added])],
    avoid: prev.avoid.filter((c) => !added.includes(c as never)),
    homeArea: p.homeArea || null,
    maxTravelMinutes: p.maxTravelMinutes && p.maxTravelMinutes > 0 ? Math.round(p.maxTravelMinutes) : null,
    summerStart: p.summerStart,
    summerEnd: p.summerEnd,
    careStart: p.careStart,
    careEnd: p.careEnd,
    budgetIsk: p.budgetIsk && p.budgetIsk > 0 ? Math.round(p.budgetIsk) : null,
  });
  await db.update(schema.children).set({ nickname, birthYear, area: prefs.homeArea }).where(eq(schema.children.id, own.child.id));
  await db
    .insert(schema.preferences)
    .values({ childId: own.child.id, data: prefs })
    .onConflictDoUpdate({ target: schema.preferences.childId, set: { data: prefs, updatedAt: new Date() } });
  let msg = "Saved.";
  if (p.refreshSuggestions) {
    const plans = await storePlans(own.child.id, "fresh");
    const balanced = plans?.find((x) => x.strategy === "balanced");
    const n = balanced ? await applyItems(own.child.id, balanced.items, true) : 0;
    msg = `Saved. ${n} new suggestion${n === 1 ? "" : "s"} – confirmed activities and time away were kept.`;
  }
  revalidatePath("/", "layout");
  refresh();
  return { ok: true, message: msg };
}

// ------------------------------------------------------------------ saved activities & alerts

export async function toggleSavedCourse(courseId: number): Promise<{ saved: boolean }> {
  const hh = await ensureHousehold();
  const db = await getDb();
  const [course] = await db.select({ id: schema.courses.id }).from(schema.courses).where(eq(schema.courses.id, courseId));
  if (!course) return { saved: false };
  const [existing] = await db.select().from(schema.savedCourses).where(and(eq(schema.savedCourses.householdId, hh.id), eq(schema.savedCourses.courseId, courseId)));
  if (existing) await db.delete(schema.savedCourses).where(eq(schema.savedCourses.id, existing.id));
  else await db.insert(schema.savedCourses).values({ householdId: hh.id, courseId }).onConflictDoNothing();
  revalidatePath("/saved");
  return { saved: !existing };
}

export async function getSavedCourseIds(): Promise<number[]> {
  const hh = await getHousehold();
  if (!hh) return [];
  const db = await getDb();
  return (await db.select({ id: schema.savedCourses.courseId }).from(schema.savedCourses).where(eq(schema.savedCourses.householdId, hh.id))).map((r) => r.id);
}

export async function updateAlertPrefs(fd: FormData) {
  const hh = await ensureHousehold();
  const prefs: Record<string, boolean> = {};
  for (const a of ALERT_TYPES) if (a.status !== "soon") prefs[a.key] = fd.get(a.key) === "on";
  const db = await getDb();
  await db.update(schema.households).set({ alertPrefs: prefs }).where(eq(schema.households.id, hh.id));
  revalidatePath("/notifications/settings");
  redirect("/notifications/settings?saved=1");
}

// ------------------------------------------------------------------ accuracy: reports & verification

export async function reportIncorrect(_: ActionState, fd: FormData): Promise<ActionState> {
  const courseId = Number(fd.get("courseId"));
  const field = str(fd, "field");
  const message = str(fd, "message");
  if (!message || message.length < 5) return { ok: false, message: "Please describe what is wrong." };
  if (message.length > 2000) return { ok: false, message: "Please keep it under 2,000 characters." };
  const db = await getDb();
  const [course] = await db.select({ id: schema.courses.id, name: schema.courses.name }).from(schema.courses).where(eq(schema.courses.id, courseId));
  if (!course) return { ok: false, message: "Course not found." };
  const hh = await getHousehold();
  await openReview(db, {
    kind: "parent_report",
    entity: "course",
    entityId: course.id,
    title: `Parent report: "${course.name}" – ${field || "general"}`,
    details: { field, message, sessionId: str(fd, "sessionId") || null },
    householdId: hh?.id ?? null,
    dedupeKey: `report:${course.id}:${hh?.id ?? "anon"}:${Date.now()}`,
  });
  return { ok: true, message: "Thank you – an administrator will check this." };
}

export async function verifyCourseAction(courseId: number): Promise<{ status: string; message: string }> {
  const r = await runJob("verify_course", "on_demand", { courseId });
  revalidatePath(`/courses/${courseId}`);
  return { status: r.status, message: r.message.split("\n")[0] };
}

export async function markAllNotificationsRead() {
  const hh = await getHousehold();
  if (!hh) return;
  const db = await getDb();
  await db
    .update(schema.notifications)
    .set({ readAt: new Date() })
    .where(and(eq(schema.notifications.householdId, hh.id), isNull(schema.notifications.readAt)));
  revalidatePath("/", "layout");
}

export async function getMyChildrenLite(season?: number): Promise<{ id: number; nickname: string; season: number }[]> {
  const hh = await getHousehold();
  if (!hh) return [];
  const db = await getDb();
  const rows = await db
    .select({ id: schema.children.id, nickname: schema.children.nickname, season: schema.children.season })
    .from(schema.children)
    .where(eq(schema.children.householdId, hh.id));
  return season == null ? rows : rows.filter((r) => r.season === season);
}

export async function getChildStatuses(sessionIds: number[]) {
  const hh = await getHousehold();
  if (!hh || !sessionIds.length) return [];
  const db = await getDb();
  return db
    .select({ childId: schema.childSessions.childId, sessionId: schema.childSessions.sessionId, status: schema.childSessions.status, locked: schema.childSessions.locked })
    .from(schema.childSessions)
    .innerJoin(schema.children, eq(schema.children.id, schema.childSessions.childId))
    .where(and(eq(schema.children.householdId, hh.id), inArray(schema.childSessions.sessionId, sessionIds)));
}

export type { Preferences };

