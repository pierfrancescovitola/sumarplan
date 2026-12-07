"use server";
/**
 * Server Actions dell'AI Planning Assistant. Ogni azione ricontrolla che il bambino appartenga alla
 * famiglia del chiamante. Le modifiche al calendario passano SOLO da applyAssistantProposal, che
 * viene chiamata quando il genitore preme "Approve", e ricontrolla tutto sullo stato attuale.
 */
import { refresh, revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { getOwnChild } from "@/lib/session";
import { buildOptimizerInput } from "@/lib/planner/load";
import { assistantAvailable, describeAssistantError } from "@/lib/ai/openai";
import { recheckOps } from "@/lib/assistant/core";
import { MAX_HISTORY, MAX_MESSAGE_CHARS } from "@/lib/assistant/chat";
import { runChatForChild } from "@/lib/assistant/server";
import type { AssistantReply, ChatTurn, Proposal } from "@/lib/assistant/types";
import { setSessionStatus } from "@/app/actions";

const Turn = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().max(8000),
  proposal: z.object({ summary: z.string(), ops: z.array(z.unknown()) }).passthrough().optional(),
  proposalState: z.enum(["pending", "approved", "rejected"]).optional(),
});

export async function sendAssistantMessage(childId: number, history: ChatTurn[]): Promise<AssistantReply> {
  const own = await getOwnChild(childId);
  if (!own) return { ok: false, error: "Not allowed." };
  if (!assistantAvailable()) return { ok: false, error: "The AI assistant isn't configured on this server." };
  const parsed = z.array(Turn).max(100).safeParse(history);
  if (!parsed.success || !parsed.data.length) return { ok: false, error: "Invalid conversation." };
  const last = parsed.data.at(-1)!;
  if (last.role !== "user" || !last.content.trim()) return { ok: false, error: "Write a message first." };
  if (last.content.length > MAX_MESSAGE_CHARS) return { ok: false, error: `Please keep messages under ${MAX_MESSAGE_CHARS.toLocaleString("en-US")} characters.` };
  try {
    const r = await runChatForChild(own.child, parsed.data.slice(-MAX_HISTORY) as ChatTurn[]);
    return { ok: true, reply: r.reply, activities: r.activities, proposal: r.proposal };
  } catch (e) {
    // Solo il tipo d'errore nei log: mai parametri della richiesta o intestazioni.
    console.error(`[assistant] turn failed: ${e instanceof Error ? e.constructor.name : typeof e}`);
    return { ok: false, error: describeAssistantError(e) };
  }
}

export async function applyAssistantProposal(childId: number, proposal: Proposal): Promise<{ ok: boolean; message: string }> {
  const own = await getOwnChild(childId);
  if (!own) return { ok: false, message: "Not allowed." };
  if (!proposal || !Array.isArray(proposal.ops) || !proposal.ops.length || proposal.ops.length > 60) return { ok: false, message: "Nothing to apply." };
  const input = await buildOptimizerInput(childId, { keepPlanned: true });
  if (!input) return { ok: false, message: "Not found." };

  const check = recheckOps(input, proposal.ops);
  if (!check.ok) return { ok: false, message: `Not applied – the calendar has changed since this was proposed: ${check.error}` };

  const db = await getDb();
  if (check.prefs) {
    const p = check.prefs;
    await db
      .insert(schema.preferences)
      .values({ childId, data: p, interpretedBy: "ai", interpretationNotes: "Updated by the planning assistant (approved by the parent).", updatedAt: new Date() })
      .onConflictDoUpdate({ target: schema.preferences.childId, set: { data: p, interpretedBy: "ai", updatedAt: new Date() } });
    if (p.homeArea && p.homeArea !== own.child.area) await db.update(schema.children).set({ area: p.homeArea }).where(eq(schema.children.id, childId));
  }

  let blocksChanged = 0;
  for (const op of proposal.ops) {
    if (op.kind === "remove_block") {
      await db.delete(schema.calendarBlocks).where(and(eq(schema.calendarBlocks.id, op.blockId), eq(schema.calendarBlocks.childId, childId)));
      blocksChanged++;
    } else if (op.kind === "add_block") {
      await db.insert(schema.calendarBlocks).values({ childId, title: op.title.slice(0, 80), kind: op.blockKind, startDate: op.startDate, endDate: op.endDate, allDay: true, countsAsCovered: op.blockKind === "childcare_arranged" });
      blocksChanged++;
    }
  }

  let added = 0;
  let removed = 0;
  const failures: string[] = [];
  for (const op of proposal.ops) {
    if (op.kind === "remove") {
      await db.delete(schema.childSessions).where(and(eq(schema.childSessions.childId, childId), eq(schema.childSessions.sessionId, op.sessionId), eq(schema.childSessions.status, "planned")));
      removed++;
    }
  }
  for (const op of proposal.ops) {
    if (op.kind !== "add") continue;
    if (op.replaceSessionId != null) {
      await db.delete(schema.childSessions).where(and(eq(schema.childSessions.childId, childId), eq(schema.childSessions.sessionId, op.replaceSessionId), eq(schema.childSessions.status, "planned")));
      removed++;
    }
    const r = await setSessionStatus(childId, op.sessionId, "planned");
    if (r?.ok) added++;
    else failures.push(r?.message ?? `Session ${op.sessionId} failed.`);
  }

  revalidatePath("/summer", "layout");
  revalidatePath(`/children/${childId}`);
  refresh();
  const parts = [
    check.prefs ? "preferences updated" : null,
    blocksChanged ? `time away updated` : null,
    added ? `${added} activit${added === 1 ? "y" : "ies"} added as suggestion${added === 1 ? "" : "s"}` : null,
    removed ? `${removed} removed` : null,
  ].filter(Boolean);
  const msg = parts.length ? `Done: ${parts.join(", ")}. Confirmed registrations were not changed.` : "Nothing changed.";
  return failures.length ? { ok: false, message: `${msg} Some changes failed: ${failures.join(" ")}` } : { ok: true, message: msg };
}
