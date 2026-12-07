/**
 * Definizioni degli strumenti (function calling OpenAI, strict mode) e prompt di sistema.
 * Il modello vede solo dati che arrivano dal database tramite questi strumenti.
 */
import type OpenAI from "openai";
import { CATEGORY_KEYS } from "@/lib/domain/taxonomy";
import { AREAS, AREA_KEYS } from "@/lib/domain/areas";
import { BLOCK_KINDS } from "@/lib/domain/status";
import { STRATEGIES, STRATEGY_ORDER } from "@/lib/optimizer/solver";
import type { Preferences } from "@/lib/domain/preferences";
import type { ChildCalendar } from "@/lib/planner/family";
import { CATEGORY_HELP } from "./core";

const nullable = (schema: Record<string, unknown>) => ({ anyOf: [schema, { type: "null" }] });
const dateStr = { type: "string", description: "YYYY-MM-DD" };
const timeStr = { type: "string", description: "HH:MM (24h)" };

export const TOOLS: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "search_activities",
      description:
        "Search the database for real activity sessions this child can do: already filtered for age, the summer window, care hours, travel limit, time away and clashes with the current calendar. Returns session ids to use in propose_changes.",
      strict: true,
      parameters: {
        type: "object",
        properties: {
          categories: nullable({ type: "array", items: { type: "string", enum: CATEGORY_KEYS } }),
          from: nullable(dateStr),
          to: nullable(dateStr),
          max_price_isk: nullable({ type: "integer" }),
          text: nullable({ type: "string", description: "Words to match in the activity or provider name" }),
          limit: nullable({ type: "integer", description: "1-20, default 10" }),
        },
        required: ["categories", "from", "to", "max_price_isk", "text", "limit"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_activity_details",
      description:
        "Full published details of the activity a session belongs to (description, venue, ages, all its sessions, registration link, data status). Check that the returned name is the activity you meant.",
      strict: true,
      parameters: {
        type: "object",
        properties: { session_id: { type: "integer", description: "Any session_id of the activity (from search results or the calendar)" } },
        required: ["session_id"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_changes",
      description:
        "Propose changes to the child's calendar and/or preferences. NOTHING is applied: the parent sees the proposal with Approve / Reject buttons. Several calls in the same turn are combined into one proposal. Use fill_open_weeks to let the planner's optimiser fill the remaining open weeks.",
      strict: true,
      parameters: {
        type: "object",
        properties: {
          summary: { type: "string", description: "One sentence describing the proposal for the parent" },
          preference_changes: nullable({
            type: "object",
            description: "Only the fields that change; null = unchanged",
            properties: {
              interests: nullable({ type: "array", items: { type: "string", enum: CATEGORY_KEYS } }),
              avoid: nullable({ type: "array", items: { type: "string", enum: CATEGORY_KEYS } }),
              home_area: nullable({ type: "string", enum: AREA_KEYS }),
              care_start: nullable(timeStr),
              care_end: nullable(timeStr),
              budget_isk: nullable({ type: "integer", description: "Total for the summer" }),
              max_travel_minutes: nullable({ type: "integer" }),
              intensity: nullable({ type: "string", enum: ["full", "some", "light"] }),
              max_weeks_same_category: nullable({ type: "integer" }),
              summer_start: nullable(dateStr),
              summer_end: nullable(dateStr),
            },
            required: ["interests", "avoid", "home_area", "care_start", "care_end", "budget_isk", "max_travel_minutes", "intensity", "max_weeks_same_category", "summer_start", "summer_end"],
            additionalProperties: false,
          }),
          add: {
            type: "array",
            items: {
              type: "object",
              properties: {
                session_id: { type: "integer" },
                replace_session_id: nullable({ type: "integer", description: "A suggested (not confirmed) session to swap out" }),
                reason: nullable({ type: "string" }),
              },
              required: ["session_id", "replace_session_id", "reason"],
              additionalProperties: false,
            },
          },
          remove_session_ids: { type: "array", items: { type: "integer" } },
          fill_open_weeks: nullable({
            type: "object",
            properties: {
              strategy: { type: "string", enum: STRATEGY_ORDER },
              replace_existing_suggestions: { type: "boolean", description: "true = rebuild all suggestions; confirmed registrations are always kept" },
            },
            required: ["strategy", "replace_existing_suggestions"],
            additionalProperties: false,
          }),
          remove_block_ids: { type: "array", items: { type: "integer" }, description: "Time away (vacation, trip, grandparents…) to remove: the block ids listed under 'Time away' in the current state" },
          add_blocks: {
            type: "array",
            description: "New time away. Suggestions on those days are proposed for removal automatically.",
            items: {
              type: "object",
              properties: {
                title: { type: "string" },
                kind: { type: "string", enum: Object.keys(BLOCK_KINDS) },
                start_date: dateStr,
                end_date: dateStr,
              },
              required: ["title", "kind", "start_date", "end_date"],
              additionalProperties: false,
            },
          },
        },
        required: ["summary", "preference_changes", "add", "remove_session_ids", "fill_open_weeks", "remove_block_ids", "add_blocks"],
        additionalProperties: false,
      },
    },
  },
];

const fmtIsk = (n: number) => `${n.toLocaleString("en-US")} ISK`;

/** Stato attuale del bambino, incluso nel prompt di sistema ad ogni turno (sempre aggiornato). */
export function childOverview(kid: ChildCalendar, prefs: Preferences, season: number, historical: boolean): string {
  const items = kid.items.length
    ? kid.items
        .map(
          (i) =>
            `- [${i.status === "registered" ? "CONFIRMED, locked" : i.status === "planned" ? "suggested" : i.status}] ${i.sessionId ? `session ${i.sessionId}` : "manual"} "${i.title}"${i.provider ? ` (${i.provider})` : ""} ${i.startDate}–${i.endDate} ${i.startTime}–${i.endTime}${i.priceIsk != null ? ` ${fmtIsk(i.priceIsk)}` : ""}${i.conflict ? ` CONFLICT: ${i.conflict}` : ""}`,
        )
        .join("\n")
    : "- (nothing yet)";
  const blocks = kid.blocks.length ? kid.blocks.map((b) => `- block ${b.id}: "${b.title}" (${b.kind}) ${b.startDate}–${b.endDate}`).join("\n") : "- none";
  const gaps = kid.gaps.length ? kid.gaps.map((g) => `- ${g.startDate}–${g.endDate} (${g.days} weekdays${g.partial ? ", partly covered" : ""})`).join("\n") : "- none";
  return [
    `Child: ${kid.nickname}, born ${kid.birthYear}, turns ${kid.age} in ${season}.`,
    `Summer ${season}${historical ? " – HISTORICAL DEMO with last summer's real listings; registrations are simulated" : ""}: ${prefs.summerStart} to ${prefs.summerEnd}. Care needed ${prefs.careStart}–${prefs.careEnd} on weekdays.`,
    `Preferences: interests [${prefs.interests.join(", ") || "none"}], avoid [${prefs.avoid.join(", ") || "none"}], home area ${prefs.homeArea ? AREAS[prefs.homeArea as keyof typeof AREAS]?.label ?? prefs.homeArea : "not set"}, budget ${prefs.budgetIsk != null ? fmtIsk(prefs.budgetIsk) : "no limit"}, max travel ${prefs.maxTravelMinutes ?? "no limit"} min, intensity ${prefs.intensity}, max ${prefs.maxWeeksSameCategory} weeks of the same category.`,
    `Coverage of needed hours: ${kid.coveragePct}%. Cost so far: confirmed ${fmtIsk(kid.costs.confirmedIsk)}, with suggestions ${fmtIsk(kid.costs.estimatedIsk)}.`,
    `Calendar:\n${items}`,
    `Time away / blocked:\n${blocks}`,
    `Open (uncovered) periods:\n${gaps}`,
  ].join("\n");
}

export function systemPrompt(overview: string, today: string): string {
  return `You are the Sumarplan planning assistant. You help a parent in Iceland choose summer activities for their child and adjust the child's summer calendar.

Today is ${today}.

RULES
- Only talk about activities returned by search_activities or get_activity_details. Never invent activities, providers, dates, times, prices, ages or availability. If something is not published, say so.
- Search with the categories filter that matches the child's tastes (e.g. animals/outdoors → nature, horse_riding, sailing). Use the text filter only for a specific activity or provider name: names are mostly in Icelandic. If one search finds nothing, try related categories before saying there is nothing, and pass on the search's note explaining why.
- Every activity in the database is a summer camp or course (námskeið). "Camps", "activities", "courses", "what can she do" mean ALL categories: search with categories null. The day_camp category is only general play camps – use it only if the parent asks for that kind specifically.
- When the parent asks what the child could do, show a few concrete options (name, dates, hours, price) from the search.
- This chat plans only for the child in CURRENT STATE (name, birth year). Ages are already applied by the search. If the parent uses another name but the same birth year, it may be a nickname: search and answer normally, starting with one short line saying you are planning for that child (name, born year). Only if the birth year is different: say the results would be for the child in CURRENT STATE, that another child can be added to the family plan from the summer page, and do not present options as if they were for the other child.
- Every calendar or preference change goes through propose_changes. The parent must approve it with a button; never say a change has been made. After proposing, briefly say what you proposed – using exactly the names and dates in the "proposed" list that propose_changes returns – and that they can approve or reject it below.
- Use only session_id values that appeared in search results, activity details, the calendar, or "[Activities shown: ...]" notes. Never guess an id; search again if needed.
- Confirmed registrations are locked: never propose removing or replacing them.
- Time away (vacations, trips, grandparents, "no activities" weeks) is listed under "Time away / blocked" with block ids. To remove it use remove_block_ids; to add it use add_blocks. After removing time away, offer to fill the freed weeks.
- Search results already ignore suggestions (they can be swapped). A result with would_replace_suggestions overlaps those suggestions: to swap, add it with replace_session_id = that suggestion's session_id (and put any further overlapping suggestion in remove_session_ids). An activity runs as separate weekly sessions: for a given week use the session_id whose dates are in that week.
- Understand the child's tastes from the conversation. When the parent describes what the child likes or dislikes, propose the matching preference_changes (interests / avoid) so future plans use them.
- If propose_changes reports rejected items, explain the reason in plain words and offer an alternative from search_activities.
- Be concise and warm. Reply in the parent's language. Use dates like "15–19 June" and prices in ISK. Do not show internal ids to the parent.
- Ask a short clarifying question when the request is ambiguous (e.g. which weeks).
- Category keys: ${CATEGORY_HELP}.
- Plan strategies for fill_open_weeks: ${STRATEGY_ORDER.map((k) => `${k} (${STRATEGIES[k].title})`).join(", ")}.

CURRENT STATE (always up to date)
${overview}`;
}
