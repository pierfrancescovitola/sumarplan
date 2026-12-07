/** Tipi condivisi tra server e client per l'AI Planning Assistant. Solo dati serializzabili. */
import type { Preferences } from "@/lib/domain/preferences";

/** A real session from the database, as shown in the chat. */
export type ActivityCard = {
  sessionId: number;
  courseId: number;
  title: string;
  provider: string | null;
  category: string | null;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  priceIsk: number | null;
  travelMinutes: number | null;
  interestMatch: boolean;
  dataStatus: string | null;
  availability: string | null;
  /** Suggerimenti (non confermati) con cui si sovrappone: andrebbero sostituiti. */
  replaces?: { sessionId: number; title: string }[];
};

export type ProposalOp =
  | { kind: "add"; sessionId: number; replaceSessionId: number | null; replaceTitle?: string | null; card: ActivityCard; reason: string | null }
  | { kind: "remove"; sessionId: number; title: string; startDate: string; endDate: string }
  | { kind: "preferences"; changes: Partial<Preferences>; summary: string[] }
  /** Periodi via (vacanze, viaggi, nonni…) – tabella calendar_blocks. */
  | { kind: "remove_block"; blockId: number; title: string; startDate: string; endDate: string }
  | { kind: "add_block"; blockKind: string; title: string; startDate: string; endDate: string };

/** A set of calendar changes waiting for the parent's approval. Nothing is applied before that. */
export type Proposal = {
  id: string;
  summary: string;
  ops: ProposalOp[];
  /** Changes the assistant asked for that were rejected by the planner's hard rules. */
  rejected: string[];
  warnings: string[];
};

export type ProposalState = "pending" | "approved" | "rejected";

export type ChatTurn = {
  role: "user" | "assistant";
  content: string;
  activities?: ActivityCard[];
  proposal?: Proposal;
  proposalState?: ProposalState;
};

export type AssistantReply =
  | { ok: true; reply: string; activities: ActivityCard[]; proposal: Proposal | null }
  | { ok: false; error: string };
