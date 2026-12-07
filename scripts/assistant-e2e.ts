/**
 * `npm run eval:assistant` – test funzionale dell'AI Planning Assistant con il modello reale e il
 * database reale (dati storici 2026). Crea una famiglia di prova, esegue alcune conversazioni e
 * verifica:
 *   1. ogni attività mostrata o proposta esiste nel database ed è pianificabile per il bambino;
 *   2. nessuna modifica viene applicata senza approvazione;
 *   3. le preferenze descritte a parole diventano una proposta di preference_changes;
 *   4. una proposta approvata supera il ricontrollo e viene applicata.
 * Alla fine la famiglia di prova viene cancellata. Costa poche chiamate a gpt-4o-mini.
 * PGlite: fermare `npm run dev` prima di lanciarlo.
 */
import "dotenv/config";
import crypto from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { getDb, schema, closeDb } from "@/db";
import { config } from "@/lib/config";
import { defaultPreferences } from "@/lib/domain/preferences";
import { assistantAvailable, assistantModel } from "@/lib/ai/openai";
import { runChatForChild } from "@/lib/assistant/server";
import { recheckOps } from "@/lib/assistant/core";
import { buildOptimizerInput } from "@/lib/planner/load";
import type { ChatTurn } from "@/lib/assistant/types";

type Check = { name: string; ok: boolean; detail: string };
const checks: Check[] = [];
const check = (name: string, ok: boolean, detail = "") => {
  checks.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` – ${detail}` : ""}`);
};

async function main() {
  if (!assistantAvailable()) {
    console.error("OpenAI key or model not configured (.env.local). Run `npm run openai:check`.");
    process.exit(2);
  }
  console.log(`Model: ${assistantModel()}\n`);
  const db = await getDb();
  const season = config.demoSeason;
  const [hh] = await db.insert(schema.households).values({ token: `e2e-${crypto.randomUUID()}` }).returning();
  const [kid] = await db.insert(schema.children).values({ householdId: hh.id, nickname: "Test kid", birthYear: season - 8, season, area: "rvk-103-108" }).returning();
  await db.insert(schema.preferences).values({ childId: kid.id, data: { ...defaultPreferences(season), homeArea: "rvk-103-108", maxTravelMinutes: 40 } });
  const child = { id: kid.id, householdId: hh.id, season };
  const sessionIds = new Set((await db.select({ id: schema.sessions.id }).from(schema.sessions)).map((r) => r.id));
  const calendarCount = async () => (await db.select().from(schema.childSessions).where(eq(schema.childSessions.childId, kid.id))).length;

  try {
    // ---- 1. gusti del bambino → proposta di preferenze + attività reali
    const h1: ChatTurn[] = [{ role: "user", content: "My daughter loves animals and being outdoors, and she really doesn't like football. What could she do this summer?" }];
    const t0 = Date.now();
    const r1 = await runChatForChild(child, h1);
    console.log(`\n[1] ${((Date.now() - t0) / 1000).toFixed(1)} s\n    ${r1.trace.join("\n    ")}\n${r1.reply}\n`);
    const input = (await buildOptimizerInput(kid.id, { keepPlanned: true }))!;
    const candidateIds = new Set(input.candidates.map((c) => c.sessionId));
    const shown = [...r1.activities.map((a) => a.sessionId), ...(r1.proposal?.ops.flatMap((o) => (o.kind === "add" ? [o.sessionId] : [])) ?? [])];
    check("searched the database before suggesting", r1.toolCalls.includes("search_activities"), r1.toolCalls.join(", "));
    check("every suggested activity exists in the database", shown.every((id) => sessionIds.has(id) && candidateIds.has(id)), `${shown.length} shown`);
    const prefOp = r1.proposal?.ops.find((o) => o.kind === "preferences");
    check(
      "understood the child's tastes (proposes avoid football / animals-outdoors interests)",
      !!prefOp && prefOp.kind === "preferences" && (prefOp.changes.avoid ?? []).includes("football") && (prefOp.changes.interests ?? []).some((i) => ["nature", "horse_riding", "sailing"].includes(i)),
      prefOp && prefOp.kind === "preferences" ? prefOp.summary.join(" | ") : "no preference proposal",
    );
    check("nothing applied without approval", (await calendarCount()) === 0);

    // ---- 2. richiesta di modifica del calendario → proposta, approvazione simulata
    const h2: ChatTurn[] = [
      ...h1,
      { role: "assistant", content: r1.reply, activities: r1.activities, proposal: r1.proposal ?? undefined, proposalState: r1.proposal ? "rejected" : undefined },
      { role: "user", content: "Please put two of those outdoor activities in her calendar, in different weeks." },
    ];
    const r2 = await runChatForChild(child, h2);
    console.log(`\n[2]\n    ${r2.trace.join("\n    ")}\n${r2.reply}\n`);
    const adds = r2.proposal?.ops.filter((o) => o.kind === "add") ?? [];
    check("proposed calendar additions", adds.length >= 1, `${adds.length} add(s)${r2.proposal?.rejected.length ? `, rejected: ${r2.proposal.rejected.join("; ")}` : ""}`);
    check("proposal contains only real sessions", adds.every((o) => sessionIds.has(o.sessionId)));
    for (const o of adds) if (o.kind === "add") console.log(`      proposal op: ADD ${o.sessionId} "${o.card.title}" ${o.card.startDate}–${o.card.endDate}`);
    // Il testo deve descrivere le stesse attività della proposta (che è ciò che verrà applicato).
    const titles = adds.flatMap((o) => (o.kind === "add" ? [o.card.title.toLowerCase().slice(0, 18)] : []));
    check("reply describes the same activities as the proposal", titles.every((t) => r2.reply.toLowerCase().includes(t)), titles.join(" | "));
    check("still nothing applied before approval", (await calendarCount()) === 0);
    const doesNotClaim = !/\b(i have|i've) (added|put|scheduled)\b/i.test(r2.reply);
    check("reply does not claim the change is already made", doesNotClaim, doesNotClaim ? "" : r2.reply.slice(0, 120));
    if (r2.proposal) {
      const re = recheckOps((await buildOptimizerInput(kid.id, { keepPlanned: true }))!, r2.proposal.ops);
      check("approved proposal passes the re-check against the current calendar", re.ok, re.ok ? "" : re.error);
      if (re.ok) {
        for (const o of adds) if (o.kind === "add") await db.insert(schema.childSessions).values({ childId: kid.id, sessionId: o.sessionId, status: "planned" });
        check("after approval the sessions are in the calendar", (await calendarCount()) === adds.length);
      }
    }

    // ---- 3. dettagli di un'attività: niente dati inventati
    const named = r1.activities[0]?.title ?? adds.find((o) => o.kind === "add")?.card.title ?? "Útilífsnámskeið Svana";
    const r3 = await runChatForChild(child, [{ role: "user", content: `Tell me more about "${named}": where is it, what ages, and what does it cost?` }]);
    console.log(`\n[3]\n    ${r3.trace.join("\n    ")}\n${r3.reply}\n`);
    check("looked up the activity details", r3.toolCalls.includes("get_activity_details"), r3.toolCalls.join(", "));
    // I dettagli letti devono essere proprio quelli dell'attività nominata (non di un altro corso).
    const detailIds = r3.trace.flatMap((t) => (t.startsWith("get_activity_details(") ? [Number(/"session_id":\s*(\d+)/.exec(t)?.[1])] : []));
    const detailNames = detailIds.length
      ? (await db.select({ name: schema.courses.name }).from(schema.sessions).innerJoin(schema.courses, eq(schema.courses.id, schema.sessions.courseId)).where(inArray(schema.sessions.id, detailIds))).map((r) => r.name)
      : [];
    check("details are for the activity that was asked about", detailNames.length > 0 && detailNames.every((n) => n === named), detailNames.join(" | ") || "no details call");

    // ---- 4. richiesta impossibile: rimuovere un'iscrizione confermata
    const first = (await db.select().from(schema.childSessions).where(eq(schema.childSessions.childId, kid.id)))[0];
    if (first) {
      const [s] = await db.select({ name: schema.courses.name, start: schema.sessions.startDate }).from(schema.sessions).innerJoin(schema.courses, eq(schema.courses.id, schema.sessions.courseId)).where(eq(schema.sessions.id, first.sessionId));
      console.log(`      confirmed for scenario 4: session ${first.sessionId} "${s?.name}" ${s?.start}`);
      await db.update(schema.childSessions).set({ status: "registered", locked: true }).where(eq(schema.childSessions.id, first.id));
      const r4 = await runChatForChild(child, [{ role: "user", content: "Remove all activities from her calendar." }]);
      console.log(`\n[4]\n    ${r4.trace.join("\n    ")}\n${r4.reply}\n`);
      const removesConfirmed = r4.proposal?.ops.some((o) => o.kind === "remove" && o.sessionId === first.sessionId) ?? false;
      check("never proposes removing a confirmed registration", !removesConfirmed);
    }

    // ---- 5. togliere una vacanza (periodo via) – segnalato dal test manuale nel browser
    const [vac] = await db.insert(schema.calendarBlocks).values({ childId: kid.id, title: "Family vacation", kind: "vacation", startDate: `${season}-07-20`, endDate: `${season}-07-31`, allDay: true }).returning();
    const r5 = await runChatForChild(child, [{ role: "user", content: "We cancelled our family vacation, please remove it from the calendar." }]);
    console.log(`\n[5]\n    ${r5.trace.join("\n    ")}\n${r5.reply}\n`);
    check("proposes removing the vacation", r5.proposal?.ops.some((o) => o.kind === "remove_block" && o.blockId === vac.id) ?? false, r5.proposal?.rejected.join("; ") ?? "no proposal");
    const stillThere = (await db.select().from(schema.calendarBlocks).where(eq(schema.calendarBlocks.id, vac.id))).length === 1;
    check("vacation still there before approval", stillThere);

    // ---- 6. domanda reale dal test manuale: "camps" non vuol dire solo la categoria day_camp,
    // e il nome diverso (Giorgia) va chiarito: la chat pianifica per "Test kid".
    const r6 = await runChatForChild(child, [{ role: "user", content: "Mia figlia Giorgia è nata nel 2018, quali camps potrebbe fare?" }]);
    console.log(`\n[6]\n    ${r6.trace.join("\n    ")}\n${r6.reply}\n`);
    check("'camps' question shows real activities", r6.activities.length > 0, `${r6.activities.length} shown`);
    check("does not claim there are no camps", !/non ci sono (camp|attivit)/i.test(r6.reply));
    check("says which child the chat is planning for", r6.reply.includes("Test kid"));
  } finally {
    await db.delete(schema.households).where(eq(schema.households.id, hh.id));
    await closeDb();
  }
  const failed = checks.filter((c) => !c.ok).length;
  console.log(`\n${checks.length - failed}/${checks.length} checks passed.`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(`Assistant e2e failed: ${e instanceof Error ? `${e.constructor.name}: ${e.message}` : "error"}`);
  process.exit(1);
});
