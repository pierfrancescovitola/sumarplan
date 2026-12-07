/**
 * Un turno di conversazione: il modello può chiamare gli strumenti più volte (max N round), poi
 * risponde. La chiamata al modello e l'accesso ai dettagli dei corsi sono iniettati, così il ciclo
 * è testabile con un modello finto.
 */
import type OpenAI from "openai";
import type { OptimizerInput } from "@/lib/optimizer/types";
import { buildProposal, describeProposalForModel, mergeProposeArgs, searchWithExplanation, type ProposeArgs, type SearchArgs } from "./core";
import { TOOLS } from "./tools";
import type { ActivityCard, ChatTurn, Proposal } from "./types";

type Msg = OpenAI.Chat.Completions.ChatCompletionMessageParam;
type Completion = OpenAI.Chat.Completions.ChatCompletion;

export type TurnDeps = {
  complete: (p: { messages: Msg[]; tools: typeof TOOLS | null }) => Promise<Completion>;
  /** Dettagli del corso a cui appartiene la sessione (un solo tipo di id per il modello). */
  sessionDetails: (sessionId: number) => Promise<unknown>;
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
    // Gli id delle attività mostrate restano disponibili al modello nei turni successivi.
    if (t.activities?.length) {
      content += `\n\n[Activities shown: ${t.activities
        .slice(0, 12)
        .map((a) => `session ${a.sessionId} = "${a.title}" ${a.startDate}–${a.endDate} ${a.startTime}–${a.endTime}`)
        .join("; ")}]`;
    }
    if (t.proposal?.ops.length) {
      const state = t.proposalState === "approved" ? "APPROVED and applied" : t.proposalState === "rejected" ? "REJECTED by the parent" : "not decided yet";
      const ids = t.proposal.ops.flatMap((o) => (o.kind === "add" ? [`session ${o.sessionId} = "${o.card.title}" ${o.card.startDate}–${o.card.endDate}`] : []));
      content += `\n\n[Earlier proposal "${t.proposal.summary}"${ids.length ? ` (${ids.join("; ")})` : ""}: ${state}]`;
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
): Promise<{ reply: string; activities: ActivityCard[]; proposal: Proposal | null; toolCalls: string[]; trace: string[] }> {
  const messages: Msg[] = [{ role: "system", content: deps.system }, ...historyToMessages(history)];
  const found = new Map<number, ActivityCard>();
  // Id che il modello ha effettivamente visto: solo questi possono entrare in una proposta, così un
  // id "indovinato" non fa aggiungere per errore un'attività diversa da quella descritta.
  const known = new Set<number>([
    ...deps.input.fixed.flatMap((f) => (f.sessionId ? [f.sessionId] : [])),
    ...history.flatMap((t) => [...(t.activities ?? []).map((a) => a.sessionId), ...(t.proposal?.ops ?? []).flatMap((o) => (o.kind === "add" ? [o.sessionId] : []))]),
  ]);
  const toolCalls: string[] = [];
  /** Nome + argomenti di ogni chiamata, per i test funzionali (mai mostrato al genitore). */
  const trace: string[] = [];
  let proposal: Proposal | null = null;
  /** Richieste di modifica accumulate nel turno (vedi mergeProposeArgs). */
  let pending: ProposeArgs | null = null;
  const unseen = new Set<number>();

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
      return { reply, activities, proposal: proposal?.ops.length ? proposal : null, toolCalls, trace };
    }
    // Mai content: null – il gateway Columbia risponde con un corpo vuoto (l'API OpenAI lo accetta).
    messages.push({ role: "assistant", content: msg.content ?? "", tool_calls: calls });
    for (const call of calls) {
      const name = call.function.name;
      toolCalls.push(name);
      trace.push(`${name}(${call.function.arguments.slice(0, 300)})`);
      let result: string;
      if (name === "search_activities") {
        const args = parseArgs<SearchArgs>(call.function.arguments);
        if (args) {
          const { cards, note } = searchWithExplanation(deps.input, args);
          cards.forEach((c) => {
            found.set(c.sessionId, c);
            known.add(c.sessionId);
          });
          result = JSON.stringify({ count: cards.length, note, sessions: cards.map((c) => ({
              session_id: c.sessionId,
              title: c.title,
              provider: c.provider,
              category: c.category,
              dates: `${c.startDate}–${c.endDate}`,
              hours: `${c.startTime}–${c.endTime}`,
              price_isk: c.priceIsk,
              travel_minutes: c.travelMinutes,
              matches_interests: c.interestMatch,
              data_status: c.dataStatus,
              availability: c.availability,
              would_replace_suggestions: c.replaces?.map((r) => ({ session_id: r.sessionId, title: r.title })) ?? [],
            })) });
        } else result = JSON.stringify({ error: "Invalid arguments" });
      } else if (name === "get_activity_details") {
        const args = parseArgs<{ session_id: number }>(call.function.arguments);
        const details = args ? await deps.sessionDetails(args.session_id) : null;
        for (const s of (details as { sessions?: { session_id?: unknown }[] } | null)?.sessions ?? []) if (typeof s.session_id === "number") known.add(s.session_id);
        result = JSON.stringify(args ? (details ?? { error: "No such activity" }) : { error: "Invalid arguments" });
      } else if (name === "propose_changes") {
        const args = parseArgs<ProposeArgs>(call.function.arguments);
        if (args) {
          const adds = args.add ?? [];
          for (const a of adds.filter((x) => !known.has(x.session_id))) unseen.add(a.session_id);
          pending = mergeProposeArgs(pending, { ...args, add: adds.filter((a) => known.has(a.session_id)), remove_session_ids: args.remove_session_ids ?? [] });
          proposal = buildProposal(deps.input, pending, proposal?.id ?? deps.newId());
          for (const id of unseen) proposal.rejected.push(`Session ${id} was not returned by a search in this conversation – search first and use the session_id from the results.`);
          result = describeProposalForModel(proposal);
        } else result = JSON.stringify({ error: "Invalid arguments" });
      } else result = JSON.stringify({ error: `Unknown tool ${name}` });
      messages.push({ role: "tool", tool_call_id: call.id, content: result });
    }
  }
  throw new Error("unreachable");
}
