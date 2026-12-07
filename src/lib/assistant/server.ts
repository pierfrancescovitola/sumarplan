/** Collegamento dell'assistente al database e al modello. Solo lato server. */
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { config } from "@/lib/config";
import { buildOptimizerInput } from "@/lib/planner/load";
import { loadFamilyCalendar } from "@/lib/planner/family";
import { getCourse } from "@/lib/queries";
import { describeEligibility } from "@/lib/domain/eligibility";
import { categoryLabel } from "@/lib/domain/taxonomy";
import { englishName } from "@/i18n/sourceText";
import { createChatCompletion } from "@/lib/ai/openai";
import { runAssistantTurn } from "./chat";
import { childOverview, systemPrompt } from "./tools";
import type { ChatTurn } from "./types";

/** Dettagli pubblicati del corso a cui appartiene una sessione, ridotti a ciò che serve al modello. */
export async function sessionDetailsForModel(sessionId: number, season: number) {
  const db = await getDb();
  const [s] = await db.select({ courseId: schema.sessions.courseId }).from(schema.sessions).where(eq(schema.sessions.id, sessionId));
  if (!s) return { error: `No session ${sessionId}. Use a session_id from search results or the calendar.` };
  const d = await getCourse(s.courseId);
  if (!d) return null;
  const c = d.course;
  return {
    name: c.name,
    name_en: englishName(c),
    provider: d.provider.name,
    category: categoryLabel(c.category),
    description: c.description,
    venue: c.venue,
    municipality: c.municipality,
    ages: describeEligibility(c) ?? c.eligibilityText ?? "not published",
    season: c.season,
    in_this_summer: c.season === season || (c.season == null && season >= config.planningSeason),
    data_status: c.dataStatus,
    registration_url: c.registrationUrl,
    source_url: c.sourceUrl,
    sessions: d.sessions.slice(0, 20).map((s) => ({
      session_id: s.id,
      label: s.label,
      dates: s.startDate && s.endDate ? `${s.startDate}–${s.endDate}` : "not published",
      times: s.startTime && s.endTime ? `${s.startTime}–${s.endTime}` : "not published",
      price_isk: s.priceIsk,
      price_notes: s.priceNotes,
      availability: s.availability,
      registration_opens_at: s.registrationOpensAt?.toISOString() ?? null,
    })),
  };
}

export async function runChatForChild(child: { id: number; householdId: number; season: number }, history: ChatTurn[]) {
  const input = await buildOptimizerInput(child.id, { keepPlanned: true });
  if (!input) throw new Error("Child not found.");
  const fam = await loadFamilyCalendar(child.householdId, child.season);
  const kid = fam.children.find((k) => k.id === child.id);
  if (!kid) throw new Error("Child not found.");
  const today = new Date().toISOString().slice(0, 10);
  return runAssistantTurn(
    {
      input,
      system: systemPrompt(childOverview(kid, input.preferences, child.season, !!input.historicalDemo), today),
      maxToolRounds: config.openai.maxToolRounds,
      newId: () => crypto.randomUUID(),
      sessionDetails: (id) => sessionDetailsForModel(id, child.season),
      complete: ({ messages, tools }) =>
        createChatCompletion({ messages, temperature: 0.3, max_completion_tokens: 1200, ...(tools ? { tools, tool_choice: "auto", parallel_tool_calls: true } : {}) }),
    },
    history,
  );
}
