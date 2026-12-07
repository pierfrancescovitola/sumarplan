/**
 * Un turno di conversazione: il modello può chiamare gli strumenti più volte (max N round), poi
 * risponde. La chiamata al modello e l'accesso ai dettagli dei corsi sono iniettati, così il ciclo
 * è testabile con un modello finto.
 */
import type OpenAI from "openai";
import type { OptimizerInput } from "@/lib/optimizer/types";
import { buildProposal, describeProposalForModel, searchActivities, type ProposeArgs, type SearchArgs } from "./core";
import { TOOLS } from "./tools";
import type { ActivityCard, ChatTurn, Proposal } from "./types";

type Msg = OpenAI.Chat.Completions.ChatCompletionMessageParam;
type Completion = OpenAI.Chat.Completions.ChatCompletion;

export type TurnDeps = {
  complete: (p: { messages: Msg[]; tools: typeof TOOLS | null }) => Promise<Completion>;
  courseDetails: (courseId: number) => Promise<unknown>;
  input: OptimizerInput;
  system: string;
  maxToolRounds: number;
  newId: () => string;
};

export const MAX_HISTORY = 20;
export const MAX_MESSAGE_CHARS = 2000;

/** La cronologia del client → messaggi per il modello, con l'esito delle proposte precedenti. */
export function historyToMessages(history: ChatTurn[]): Msg[] {
  return history.slice(-MAX_HISTORY).map((t): Msg => {
    if (t.role === "user") return { role: "user", content: t.content.slice(0, MAX_MESSAGE_CHARS) };
    let content = t.content.slice(0, MAX_MESSAGE_CHARS);
    if (t.proposal?.ops.length) {
      const state = t.proposalState === "approved" ? "APPROVED and applied" : t.proposalState === "rejected" ? "REJECTED by the parent" : "not decided yet";
      content += `\n\n[Earlier proposal "${t.proposal.summary}": ${state}]`;
    }
    return { role: "assistant", content };
  });
}

function parseArgs<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function runAssistantTurn(
  deps: TurnDeps,
  history: ChatTurn[],
): Promise<{ reply: string; activities: ActivityCard[]; proposal: Proposal | null; toolCalls: string[] }> {
  const messages: Msg[] = [{ role: "system", content: deps.system }, ...historyToMessages(history)];
  const found = new Map<number, ActivityCard>();
  const toolCalls: string[] = [];
  let proposal: Proposal | null = null;

  for (let round = 0; round <= deps.maxToolRounds; round++) {
    const lastRound = round === deps.maxToolRounds;
    // All'ultimo round niente strumenti: il modello deve rispondere con quello che ha.
    const res = await deps.complete({ messages, tools: lastRound ? null : TOOLS });
    const msg = res.choices[0]?.message;
    if (!msg) throw new Error("Empty answer from the AI service.");
    const calls = (msg.tool_calls ?? []).filter((c) => c.type === "function");
    if (!calls.length) {
      const reply = msg.content?.trim() || (proposal ? "I've prepared the changes below – approve or reject them." : "Sorry, I couldn't produce an answer.");
      // Mostra le attività trovate, prima quelle citate nella risposta.
      const lower = reply.toLowerCase();
      const activities = [...found.values()]
        .sort((a, b) => Number(lower.includes(b.title.toLowerCase())) - Number(lower.includes(a.title.toLowerCase())))
        .filter((a) => !proposal?.ops.some((o) => o.kind === "add" && o.sessionId === a.sessionId))
        .slice(0, 6);
      return { reply, activities, proposal: proposal?.ops.length ? proposal : null, toolCalls };
    }
    messages.push({ role: "assistant", content: msg.content ?? null, tool_calls: calls });
    for (const call of calls) {
      const name = call.function.name;
      toolCalls.push(name);
      let result: string;
      if (name === "search_activities") {
        const args = parseArgs<SearchArgs>(call.function.arguments);
        const cards = args ? searchActivities(deps.input, args) : [];
        cards.forEach((c) => found.set(c.sessionId, c));
        result = args
          ? JSON.stringify({ count: cards.length, sessions: cards.map(({ interestMatch, ...c }) => ({ ...c, matches_interests: interestMatch })) })
          : JSON.stringify({ error: "Invalid arguments" });
      } else if (name === "get_activity_details") {
        const args = parseArgs<{ course_id: number }>(call.function.arguments);
        result = JSON.stringify(args ? ((await deps.courseDetails(args.course_id)) ?? { error: "No such activity" }) : { error: "Invalid arguments" });
      } else if (name === "propose_changes") {
        const args = parseArgs<ProposeArgs>(call.function.arguments);
        if (args) {
          proposal = buildProposal(deps.input, { ...args, add: args.add ?? [], remove_session_ids: args.remove_session_ids ?? [] }, deps.newId());
          result = describeProposalForModel(proposal);
        } else result = JSON.stringify({ error: "Invalid arguments" });
      } else result = JSON.stringify({ error: `Unknown tool ${name}` });
      messages.push({ role: "tool", tool_call_id: call.id, content: result });
    }
  }
  throw new Error("unreachable");
}
