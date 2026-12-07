/**
 * Logica pura dell'AI Planning Assistant: ricerca di attività reali e costruzione delle proposte di
 * modifica del calendario. Nessun accesso a DB o rete, così è testabile in isolamento.
 *
 * Ogni regola di pianificazione è quella del solver esistente (findWeekAlternatives, generatePlan,
 * exclusionReason): l'assistente non può proporre ciò che il planner non permetterebbe.
 */
import { PreferencesSchema, type Preferences } from "@/lib/domain/preferences";
import { CATEGORIES, categoryLabel, isCategory } from "@/lib/domain/taxonomy";
import { AREAS, isArea } from "@/lib/domain/areas";
import { BLOCK_KINDS } from "@/lib/domain/status";
import { addDays, isValidDate, isValidTime, mondayOf, toMinutes, type ISODate } from "@/lib/domain/dates";
import { STRATEGIES, exclusionReason, findWeekAlternatives, generatePlan } from "@/lib/optimizer/solver";
import type { FixedItem, OptimizerInput, PlanItem, StrategyKey } from "@/lib/optimizer/types";
import type { ActivityCard, Proposal, ProposalOp } from "./types";

// ------------------------------------------------------------------ ricerca

export type SearchArgs = {
  categories: string[] | null;
  from: string | null;
  to: string | null;
  max_price_isk: number | null;
  text: string | null;
  limit: number | null;
};

function mondaysBetween(from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let m = mondayOf(from); m <= to; m = addDays(m, 7)) out.push(m);
  return out;
}

export function toCard(item: PlanItem, prefs: Preferences): ActivityCard {
  return {
    sessionId: item.sessionId!,
    courseId: item.courseId!,
    title: item.title,
    provider: item.provider,
    category: item.category,
    startDate: item.startDate,
    endDate: item.endDate,
    startTime: item.startTime,
    endTime: item.endTime,
    priceIsk: item.priceIsk,
    travelMinutes: item.travelMinutes,
    interestMatch: !!(item.category && prefs.interests.includes(item.category)),
    dataStatus: item.dataStatus,
    availability: item.availability,
  };
}

/**
 * Sessioni reali che il bambino può fare senza violare alcun vincolo (età, orari di copertura,
 * viaggio, periodi bloccati, sovrapposizioni con ciò che è già in calendario).
 */
export function searchActivities(input: OptimizerInput, args: SearchArgs): ActivityCard[] {
  const p = input.preferences;
  const from = args.from && isValidDate(args.from) && args.from > p.summerStart ? args.from : p.summerStart;
  const to = args.to && isValidDate(args.to) && args.to < p.summerEnd ? args.to : p.summerEnd;
  const cats = (args.categories ?? []).filter(isCategory);
  // Il testo del modello è spesso in inglese e i titoli in islandese: si confronta parola per parola
  // anche con l'etichetta e le parole chiave (anche islandesi) della categoria.
  const words = (args.text ?? "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
  const haystack = (it: PlanItem) => {
    const cat = it.category && isCategory(it.category) ? CATEGORIES[it.category] : null;
    return [it.title, it.provider ?? "", cat?.label ?? "", ...(cat?.keywords ?? [])].join(" ").toLowerCase();
  };
  const seen = new Set<number>();
  const out: ActivityCard[] = [];
  // I suggerimenti non confermati sono sostituibili: non bloccano la ricerca, ma ogni risultato dice
  // quali sostituirebbe. Le iscrizioni confermate e i periodi via restano vincoli rigidi.
  const planned = input.fixed.filter((f) => !f.locked && f.kind === "session" && f.sessionId);
  const inCalendar = new Set(input.fixed.map((f) => f.sessionId).filter(Boolean));
  const searchInput: OptimizerInput = { ...input, fixed: input.fixed.filter((f) => f.locked || f.kind !== "session") };
  for (const week of mondaysBetween(from, to)) {
    for (const alt of findWeekAlternatives(searchInput, week, { limit: 500 })) {
      const it = alt.item;
      if (!it.sessionId || seen.has(it.sessionId) || inCalendar.has(it.sessionId)) continue;
      if (it.startDate > to || it.endDate < from) continue;
      if (cats.length && !(it.category && cats.includes(it.category as never))) continue;
      if (args.max_price_isk != null && (it.priceIsk == null || it.priceIsk > args.max_price_isk)) continue;
      if (words.length) {
        const h = haystack(it);
        if (!words.some((w) => h.includes(w))) continue;
      }
      seen.add(it.sessionId);
      const replaces = planned
        .filter((f) => f.startDate <= it.endDate && f.endDate >= it.startDate && toMinutes(f.startTime) < toMinutes(it.endTime) && toMinutes(it.startTime) < toMinutes(f.endTime))
        .map((f) => ({ sessionId: f.sessionId!, title: f.title }));
      out.push({ ...toCard(it, p), ...(replaces.length ? { replaces } : {}) });
    }
  }
  out.sort((a, b) => Number(b.interestMatch) - Number(a.interestMatch) || a.startDate.localeCompare(b.startDate) || a.sessionId - b.sessionId);
  return out.slice(0, Math.min(Math.max(args.limit ?? 10, 1), 20));
}

/**
 * Ricerca con un solo rilassamento (via il filtro testuale) e, se non resta nulla, il perché:
 * quante sessioni di quelle categorie esistono e quale regola le esclude. Così il modello può
 * spiegare il vuoto invece di inventare.
 */
export function searchWithExplanation(input: OptimizerInput, args: SearchArgs): { cards: ActivityCard[]; note: string | null } {
  let cards = searchActivities(input, args);
  let note: string | null = null;
  if (!cards.length && args.text && args.categories?.length) {
    cards = searchActivities(input, { ...args, categories: null });
    if (cards.length) note = `Nothing in the requested categories matched "${args.text}"; these match the name in other categories.`;
  }
  if (!cards.length && args.text) {
    cards = searchActivities(input, { ...args, text: null });
    if (cards.length) note = `Nothing matched the words "${args.text}"; showing all matches for the other filters instead.`;
  }
  if (!cards.length && args.categories?.length) {
    // Nessuna sessione nelle categorie chieste: spiega perché e mostra comunque le altre attività
    // adatte, così il modello non conclude "non c'è niente" quando c'è (es. "camps" letto come day_camp).
    const others = searchActivities(input, { ...args, categories: null, text: null });
    if (others.length) {
      return { cards: others, note: `${whyNothing(input, args.categories)} These are OTHER activities (other categories) that do fit – every activity in the database is a summer camp/course; offer these.` };
    }
  }
  if (!cards.length) note = whyNothing(input, args.categories);
  return { cards, note };
}

/** Perché nessuna sessione di queste categorie è adatta: conteggio per regola di esclusione. */
function whyNothing(input: OptimizerInput, categories: string[] | null): string {
  const cats = (categories ?? []).filter(isCategory);
  const pool = input.candidates.filter((c) => !cats.length || (c.category && cats.includes(c.category as never)));
  const reasons: Record<string, number> = {};
  for (const c of pool) {
    const r = exclusionReason(c, input) ?? "Clashes with the calendar, time away, or outside the requested dates";
    reasons[r] = (reasons[r] ?? 0) + 1;
  }
  const what = cats.length ? ` for ${cats.map(categoryLabel).join(", ")}` : "";
  return pool.length
    ? `No session fits${what}. Of ${pool.length} session(s) in the database${what}: ${Object.entries(reasons).map(([r, n]) => `${n} – ${r}`).join("; ")}.`
    : `The database has no sessions${what} this summer.`;
}

// ------------------------------------------------------------------ preferenze

export type PreferenceChangeArgs = {
  interests: string[] | null;
  avoid: string[] | null;
  home_area: string | null;
  care_start: string | null;
  care_end: string | null;
  budget_isk: number | null;
  max_travel_minutes: number | null;
  intensity: "full" | "some" | "light" | null;
  max_weeks_same_category: number | null;
  summer_start: string | null;
  summer_end: string | null;
};

const fmtCats = (xs: string[]) => (xs.length ? xs.map(categoryLabel).join(", ") : "none");

/** Unisce le modifiche (null = invariato) e valida con lo schema delle preferenze. */
export function mergePreferences(
  current: Preferences,
  ch: PreferenceChangeArgs,
  season: number,
): { ok: true; prefs: Preferences; changes: Partial<Preferences>; summary: string[] } | { ok: false; error: string } {
  const changes: Partial<Preferences> = {};
  const summary: string[] = [];
  if (ch.interests) {
    changes.interests = [...new Set(ch.interests.filter(isCategory))];
    summary.push(`Interests: ${fmtCats(changes.interests)} (was: ${fmtCats(current.interests)})`);
  }
  if (ch.avoid) {
    changes.avoid = [...new Set(ch.avoid.filter(isCategory))];
    summary.push(`Avoid: ${fmtCats(changes.avoid)} (was: ${fmtCats(current.avoid)})`);
  }
  if (ch.home_area) {
    if (!isArea(ch.home_area)) return { ok: false, error: `Unknown area "${ch.home_area}".` };
    changes.homeArea = ch.home_area;
    summary.push(`Home area: ${AREAS[ch.home_area].label}`);
  }
  if (ch.care_start) {
    if (!isValidTime(ch.care_start)) return { ok: false, error: "care_start must be HH:MM." };
    changes.careStart = ch.care_start;
  }
  if (ch.care_end) {
    if (!isValidTime(ch.care_end)) return { ok: false, error: "care_end must be HH:MM." };
    changes.careEnd = ch.care_end;
  }
  if (ch.care_start || ch.care_end) summary.push(`Hours needed: ${changes.careStart ?? current.careStart}–${changes.careEnd ?? current.careEnd} (was ${current.careStart}–${current.careEnd})`);
  if (ch.budget_isk != null) {
    changes.budgetIsk = ch.budget_isk;
    summary.push(`Summer budget: ${ch.budget_isk.toLocaleString("en-US")} ISK`);
  }
  if (ch.max_travel_minutes != null) {
    changes.maxTravelMinutes = ch.max_travel_minutes;
    summary.push(`Max travel: ${ch.max_travel_minutes} min`);
  }
  if (ch.intensity) {
    changes.intensity = ch.intensity;
    summary.push(`Intensity: ${ch.intensity}`);
  }
  if (ch.max_weeks_same_category != null) {
    changes.maxWeeksSameCategory = ch.max_weeks_same_category;
    summary.push(`Max weeks of the same kind: ${ch.max_weeks_same_category}`);
  }
  if (ch.summer_start) changes.summerStart = ch.summer_start;
  if (ch.summer_end) changes.summerEnd = ch.summer_end;
  if (ch.summer_start || ch.summer_end) summary.push(`Summer window: ${changes.summerStart ?? current.summerStart} – ${changes.summerEnd ?? current.summerEnd}`);

  const parsed = PreferencesSchema.safeParse({ ...current, ...changes });
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const p = parsed.data;
  if (p.summerEnd < p.summerStart) return { ok: false, error: "Summer end must be after summer start." };
  if (p.summerStart.slice(0, 4) !== String(season) || p.summerEnd.slice(0, 4) !== String(season)) return { ok: false, error: `Summer dates must be in ${season}.` };
  if (toMinutes(p.careEnd) <= toMinutes(p.careStart)) return { ok: false, error: "Care end time must be after the start time." };
  if (!summary.length) return { ok: false, error: "No preference change given." };
  return { ok: true, prefs: p, changes, summary };
}

// ------------------------------------------------------------------ proposte

export type ProposeArgs = {
  summary: string;
  preference_changes: PreferenceChangeArgs | null;
  add: { session_id: number; replace_session_id: number | null; reason: string | null }[];
  remove_session_ids: number[];
  fill_open_weeks: { strategy: StrategyKey; replace_existing_suggestions: boolean } | null;
  /** Periodi via da togliere (id dal calendario). Opzionale per compatibilità con i test. */
  remove_block_ids?: number[];
  /** Nuovi periodi via. */
  add_blocks?: { title: string; kind: string; start_date: string; end_date: string }[];
};

const fmtShort = (a: string, b: string) => `${a}–${b}`;

/** Validazione di un nuovo periodo via: date valide, nell'estate del bambino, tipo noto. */
export function checkBlock(input: OptimizerInput, b: { title: string; kind: string; start_date: string; end_date: string }): string | null {
  if (!(b.kind in BLOCK_KINDS)) return `Unknown kind of time away "${b.kind}".`;
  if (!isValidDate(b.start_date) || !isValidDate(b.end_date)) return "Time away needs dates as YYYY-MM-DD.";
  if (b.end_date < b.start_date) return "Time away must end after it starts.";
  if (b.start_date.slice(0, 4) !== String(input.season) || b.end_date.slice(0, 4) !== String(input.season)) return `Time away must be in summer ${input.season}.`;
  return null;
}

function fixedFromCard(card: ActivityCard, input: OptimizerInput): FixedItem {
  const c = input.candidates.find((x) => x.sessionId === card.sessionId)!;
  return {
    key: `session:${card.sessionId}`,
    kind: "session",
    sessionId: card.sessionId,
    courseId: card.courseId,
    title: card.title,
    category: card.category,
    startDate: card.startDate,
    endDate: card.endDate,
    weekdays: c.weekdays,
    startTime: card.startTime,
    endTime: card.endTime,
    priceIsk: card.priceIsk,
    location: c.location,
    locked: false,
    personalStatus: "planned",
  };
}

/** Una sessione può essere aggiunta? Stesse regole di "Find activities for this week". */
export function checkAdd(
  input: OptimizerInput,
  sessionId: number,
  replaceSessionId: number | null,
): { ok: true; card: ActivityCard; warnings: string[] } | { ok: false; error: string } {
  const c = input.candidates.find((x) => x.sessionId === sessionId);
  if (!c) return { ok: false, error: `Session ${sessionId} is not a summer ${input.season} activity in the database.` };
  const name = `"${c.courseName}"`;
  if (input.fixed.some((f) => f.sessionId === sessionId)) return { ok: false, error: `${name} (session ${sessionId}, ${c.startDate}–${c.endDate}) is already in the calendar – for another week, use the session_id of that week's session.` };
  if (replaceSessionId != null) {
    const old = input.fixed.find((f) => f.sessionId === replaceSessionId);
    if (!old) return { ok: false, error: `Session ${replaceSessionId} (to replace) is not in the calendar.` };
    if (old.locked) return { ok: false, error: `"${old.title}" is a confirmed registration and can't be replaced by the assistant.` };
  }
  if (input.notInterested.includes(sessionId)) return { ok: false, error: `${name} was removed by the parent earlier (marked not interested).` };
  const reason = exclusionReason(c, input);
  if (reason) return { ok: false, error: `${name} can't be planned: ${reason}.` };
  const alts = findWeekAlternatives(input, mondayOf(c.startDate!), { replaceKey: replaceSessionId != null ? `session:${replaceSessionId}` : null, limit: 10_000 });
  const hit = alts.find((a) => a.item.sessionId === sessionId);
  if (!hit) return { ok: false, error: `${name} (${c.startDate}–${c.endDate}, ${c.startTime}–${c.endTime}) clashes with something already in the calendar, a period away, or the travel time between activities.` };
  return { ok: true, card: toCard(hit.item, input.preferences), warnings: hit.item.warnings };
}

/**
 * Converte la richiesta del modello in una proposta concreta e validata. Ordine: preferenze →
 * rimozioni → aggiunte → riempimento settimane libere (con il solver, sulle preferenze aggiornate).
 * Le operazioni non valide finiscono in `rejected` con il motivo; niente viene applicato qui.
 */
export function buildProposal(base: OptimizerInput, args: ProposeArgs, id: string): Proposal {
  let input: OptimizerInput = { ...base, fixed: [...base.fixed] };
  const ops: ProposalOp[] = [];
  const rejected: string[] = [];
  const warnings = new Set<string>();

  if (args.preference_changes) {
    const m = mergePreferences(input.preferences, args.preference_changes, input.season);
    if (m.ok) {
      ops.push({ kind: "preferences", changes: m.changes, summary: m.summary });
      input = { ...input, preferences: m.prefs };
    } else if (m.error !== "No preference change given.") rejected.push(`Preferences: ${m.error}`);
  }

  const removeOne = (sessionId: number) => {
    const f = input.fixed.find((x) => x.sessionId === sessionId);
    if (!f) return rejected.push(`Session ${sessionId} is not in the calendar, so it can't be removed.`);
    if (f.locked) return rejected.push(`"${f.title}" is a confirmed registration; the parent must unlock it in the calendar first.`);
    ops.push({ kind: "remove", sessionId, title: f.title, startDate: f.startDate, endDate: f.endDate });
    input.fixed = input.fixed.filter((x) => x.sessionId !== sessionId);
  };

  // Periodi via: prima si tolgono (liberano settimane), poi si aggiungono (le attività suggerite in
  // quei giorni vengono proposte per la rimozione; le iscrizioni confermate restano, con un avviso).
  for (const bid of new Set(args.remove_block_ids ?? [])) {
    const b = input.blocks.find((x) => x.id === bid);
    if (!b) {
      rejected.push(`Time away ${bid} is not in the calendar.`);
      continue;
    }
    ops.push({ kind: "remove_block", blockId: b.id, title: b.title, startDate: b.startDate, endDate: b.endDate });
    input = { ...input, blocks: input.blocks.filter((x) => x.id !== bid) };
  }
  for (const nb of args.add_blocks ?? []) {
    const err = checkBlock(input, nb);
    if (err) {
      rejected.push(err);
      continue;
    }
    const title = (nb.title || BLOCK_KINDS[nb.kind as keyof typeof BLOCK_KINDS]).slice(0, 80);
    ops.push({ kind: "add_block", blockKind: nb.kind, title, startDate: nb.start_date, endDate: nb.end_date });
    input = { ...input, blocks: [...input.blocks, { id: -1 - input.blocks.length, title, kind: nb.kind, startDate: nb.start_date, endDate: nb.end_date, allDay: true, startTime: null, endTime: null, countsAsCovered: nb.kind === "childcare_arranged" }] };
    for (const f of [...input.fixed]) {
      if (f.startDate > nb.end_date || f.endDate < nb.start_date) continue;
      if (f.locked) warnings.add(`"${f.title}" (${fmtShort(f.startDate, f.endDate)}) is confirmed and overlaps the time away – check with the provider.`);
      else if (f.kind === "session" && f.sessionId) removeOne(f.sessionId);
    }
  }

  for (const sid of new Set(args.remove_session_ids)) if (!ops.some((o) => o.kind === "remove" && o.sessionId === sid)) removeOne(sid);

  for (const a of args.add) {
    const r = checkAdd(input, a.session_id, a.replace_session_id);
    if (!r.ok) {
      rejected.push(r.error);
      continue;
    }
    let replaced: number | null = null;
    let replaceTitle: string | null = null;
    if (a.replace_session_id != null) {
      replaced = a.replace_session_id;
      replaceTitle = input.fixed.find((x) => x.sessionId === replaced)?.title ?? null;
      input.fixed = input.fixed.filter((x) => x.sessionId !== replaced);
    }
    ops.push({ kind: "add", sessionId: a.session_id, replaceSessionId: replaced, replaceTitle, card: r.card, reason: a.reason });
    input.fixed.push(fixedFromCard(r.card, input));
    r.warnings.forEach((w) => warnings.add(`${r.card.title}: ${w}`));
  }

  if (args.fill_open_weeks) {
    const strategy = args.fill_open_weeks.strategy in STRATEGIES ? args.fill_open_weeks.strategy : "balanced";
    if (args.fill_open_weeks.replace_existing_suggestions) {
      const justAdded = new Set(ops.filter((o) => o.kind === "add").map((o) => o.sessionId));
      for (const f of input.fixed) if (!f.locked && f.kind === "session" && f.sessionId && !justAdded.has(f.sessionId)) removeOne(f.sessionId);
    }
    const plan = generatePlan(input, strategy);
    for (const it of plan.items.filter((i) => i.source === "chosen" && i.sessionId)) {
      const card = toCard(it, input.preferences);
      // Rimossa e poi riscelta dal solver: nessuna modifica netta.
      const removedIdx = ops.findIndex((o) => o.kind === "remove" && o.sessionId === it.sessionId);
      if (removedIdx >= 0) {
        ops.splice(removedIdx, 1);
        input.fixed.push(fixedFromCard(card, input));
        continue;
      }
      ops.push({ kind: "add", sessionId: it.sessionId!, replaceSessionId: null, card, reason: `Fills an open week (${STRATEGIES[strategy].title} plan)` });
      it.warnings.forEach((w) => warnings.add(`${it.title}: ${w}`));
    }
    if (!plan.items.some((i) => i.source === "chosen")) rejected.push("No activities fit the open weeks with these preferences.");
  }

  if (input.historicalDemo && ops.some((o) => o.kind === "add")) warnings.add(`Summer ${input.season} is a demonstration with past listings: registrations are simulated.`);
  return { id, summary: args.summary.slice(0, 300), ops, rejected, warnings: [...warnings] };
}

/**
 * Ricontrollo al momento dell'approvazione, sullo stato attuale del calendario (può essere cambiato
 * dopo la proposta, o il client può aver alterato le operazioni). Tutto o niente.
 */
export function recheckOps(
  base: OptimizerInput,
  ops: ProposalOp[],
): { ok: true; prefs: Preferences | null } | { ok: false; error: string } {
  const input: OptimizerInput = { ...base, fixed: [...base.fixed], blocks: [...base.blocks] };
  let prefs: Preferences | null = null;
  for (const op of ops) {
    if (op.kind === "remove_block") {
      if (!input.blocks.some((b) => b.id === op.blockId)) return { ok: false, error: `"${op.title}" is no longer in the calendar.` };
      input.blocks = input.blocks.filter((b) => b.id !== op.blockId);
    } else if (op.kind === "add_block") {
      const err = checkBlock(input, { title: op.title, kind: op.blockKind, start_date: op.startDate, end_date: op.endDate });
      if (err) return { ok: false, error: err };
      input.blocks.push({ id: -1 - input.blocks.length, title: op.title, kind: op.blockKind, startDate: op.startDate, endDate: op.endDate, allDay: true, startTime: null, endTime: null, countsAsCovered: op.blockKind === "childcare_arranged" });
    } else if (op.kind === "preferences") {
      const parsed = PreferencesSchema.safeParse({ ...input.preferences, ...op.changes });
      if (!parsed.success) return { ok: false, error: "The preference change is no longer valid." };
      const p = parsed.data;
      if (p.summerEnd < p.summerStart || toMinutes(p.careEnd) <= toMinutes(p.careStart)) return { ok: false, error: "The preference change is no longer valid." };
      if (p.summerStart.slice(0, 4) !== String(input.season) || p.summerEnd.slice(0, 4) !== String(input.season)) return { ok: false, error: `Summer dates must be in ${input.season}.` };
      prefs = p;
      input.preferences = p;
    } else if (op.kind === "remove") {
      const f = input.fixed.find((x) => x.sessionId === op.sessionId);
      if (!f) return { ok: false, error: `"${op.title}" is no longer in the calendar.` };
      if (f.locked) return { ok: false, error: `"${op.title}" is now a confirmed registration and can't be removed.` };
      input.fixed = input.fixed.filter((x) => x.sessionId !== op.sessionId);
    }
  }
  for (const op of ops) {
    if (op.kind !== "add") continue;
    const r = checkAdd(input, op.sessionId, op.replaceSessionId);
    if (!r.ok) return { ok: false, error: r.error };
    if (op.replaceSessionId != null) input.fixed = input.fixed.filter((x) => x.sessionId !== op.replaceSessionId);
    input.fixed.push(fixedFromCard(r.card, input));
  }
  return { ok: true, prefs };
}

/**
 * Più chiamate a propose_changes nello stesso turno si sommano (il modello spesso manda prima le
 * aggiunte e poi le preferenze): preferenze unite campo per campo, aggiunte e rimozioni accumulate
 * (l'ultima indicazione per una sessione vince), riempimento: l'ultimo richiesto.
 */
export function mergeProposeArgs(prev: ProposeArgs | null, next: ProposeArgs): ProposeArgs {
  if (!prev) return next;
  const pc = prev.preference_changes;
  const nc = next.preference_changes;
  const prefs = pc && nc ? (Object.fromEntries(Object.keys(nc).map((k) => [k, nc[k as keyof PreferenceChangeArgs] ?? pc[k as keyof PreferenceChangeArgs]])) as PreferenceChangeArgs) : (nc ?? pc);
  const add = new Map(prev.add.map((a) => [a.session_id, a]));
  for (const a of next.add) add.set(a.session_id, a);
  return {
    summary: [prev.summary, next.summary].filter(Boolean).join(" "),
    preference_changes: prefs,
    add: [...add.values()],
    remove_session_ids: [...new Set([...prev.remove_session_ids, ...next.remove_session_ids])],
    fill_open_weeks: next.fill_open_weeks ?? prev.fill_open_weeks,
    remove_block_ids: [...new Set([...(prev.remove_block_ids ?? []), ...(next.remove_block_ids ?? [])])],
    add_blocks: [...(prev.add_blocks ?? []), ...(next.add_blocks ?? [])].filter((b, i, all) => all.findIndex((x) => x.start_date === b.start_date && x.end_date === b.end_date && x.kind === b.kind) === i),
  };
}

/** Testo breve per il modello: cosa è stato proposto e cosa è stato scartato (e perché). */
export function describeProposalForModel(p: Proposal): string {
  const lines = p.ops.map((o) =>
    o.kind === "add"
      ? `ADD session ${o.sessionId} "${o.card.title}" ${o.card.startDate}–${o.card.endDate} ${o.card.startTime}–${o.card.endTime}${o.card.priceIsk != null ? ` ${o.card.priceIsk} ISK` : ""}${o.replaceSessionId ? ` (replacing ${o.replaceSessionId})` : ""}`
      : o.kind === "remove"
        ? `REMOVE session ${o.sessionId} "${o.title}" ${o.startDate}–${o.endDate}`
        : o.kind === "remove_block"
          ? `REMOVE TIME AWAY "${o.title}" ${o.startDate}–${o.endDate}`
          : o.kind === "add_block"
            ? `ADD TIME AWAY "${o.title}" (${o.blockKind}) ${o.startDate}–${o.endDate}`
            : `PREFERENCES ${o.summary.join("; ")}`,
  );
  return JSON.stringify({
    status: p.ops.length ? "shown_to_parent_waiting_for_approval" : "nothing_to_propose",
    note: "Nothing has been changed yet. The parent sees Approve / Reject buttons. Do not say the change is done.",
    proposed: lines,
    rejected: p.rejected,
    warnings: p.warnings,
  });
}

export const CATEGORY_HELP = Object.entries(CATEGORIES)
  .map(([k, v]) => `${k} (${v.label})`)
  .join(", ");
