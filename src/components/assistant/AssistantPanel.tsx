"use client";
/**
 * AI Planning Assistant: chat laterale per un bambino. Il modello propone, il genitore approva.
 * Nessuna modifica al calendario senza il click su "Approve" (o su "Add" di una singola attività).
 */
import { Fragment, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { Check, Loader2, Minus, Plane, Plus, Send, Settings2, Sparkles, X } from "lucide-react";
import { applyAssistantProposal, sendAssistantMessage } from "@/app/assistant/actions";
import { addToPlan } from "@/app/actions";
import { groupOf } from "@/lib/domain/groups";
import { GroupIcon, btn } from "@/components/ui";
import { fmtRange, isk } from "@/components/summer/calendarUtils";
import type { ActivityCard, ChatTurn, Proposal } from "@/lib/assistant/types";

const starters = (name: string) => [
  `${name} loves animals and being outside, but not ball games.`,
  `What could ${name} do in the open weeks?`,
  "Fill the open weeks – cheaper is better.",
  "Swap one of the suggestions for something creative.",
];

/** Markdown minimo: **grassetto** e righe che iniziano con "- ". */
function RichText({ text }: { text: string }) {
  const inline = (s: string) => s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith("**") && p.endsWith("**") ? <strong key={i}>{p.slice(2, -2)}</strong> : <Fragment key={i}>{p}</Fragment>));
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) blocks.push(<ul key={`l${blocks.length}`} className="my-1 list-disc space-y-0.5 pl-5">{list.map((l, i) => <li key={i}>{inline(l)}</li>)}</ul>);
    list = [];
  };
  for (const line of text.split("\n")) {
    const m = /^\s*(?:[-*•]|\d+\.)\s+(.*)$/.exec(line);
    if (m) list.push(m[1]);
    else {
      flush();
      if (line.trim()) blocks.push(<p key={`p${blocks.length}`}>{inline(line)}</p>);
    }
  }
  flush();
  return <div className="space-y-1.5">{blocks}</div>;
}

function ActivityRow({ a, action }: { a: ActivityCard; action?: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-fjord-50 text-fjord-700">
        <GroupIcon group={groupOf(a.category)} className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <Link href={`/courses/${a.courseId}`} className="font-semibold text-slate-900 hover:underline">
          {a.title}
        </Link>
        {a.provider && <p className="truncate text-xs text-slate-500">{a.provider}</p>}
        <p className="mt-0.5 text-xs text-slate-600">
          {fmtRange(a.startDate, a.endDate)} · {a.startTime}–{a.endTime} · {isk(a.priceIsk)}
          {a.travelMinutes != null && ` · ~${a.travelMinutes} min away`}
        </p>
        {a.interestMatch && <span className="mt-1 inline-block rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">Matches interests</span>}
      </div>
      {action}
    </div>
  );
}

function ProposalCard({ p, state, busy, onApprove, onReject }: { p: Proposal; state: ChatTurn["proposalState"]; busy: boolean; onApprove: () => void; onReject: () => void }) {
  return (
    <div className="rounded-2xl border border-fjord-200 bg-fjord-50/60 p-3" data-testid="assistant-proposal">
      <p className="text-xs font-semibold uppercase tracking-wide text-fjord-800">Proposed changes</p>
      <p className="mt-1 text-sm text-slate-800">{p.summary}</p>
      <ul className="mt-2 space-y-2">
        {p.ops.map((o, i) => (
          <li key={i}>
            {o.kind === "add" && (
              <div className="flex gap-2">
                <Plus className="mt-3 h-4 w-4 shrink-0 text-emerald-700" aria-label="Add" />
                <div className="min-w-0 flex-1">
                  <ActivityRow a={o.card} />
                  {(o.reason || o.replaceSessionId) && <p className="mt-1 text-xs text-slate-500">{[o.replaceSessionId ? (o.replaceTitle ? `Replaces “${o.replaceTitle}”.` : "Replaces a current suggestion.") : null, o.reason].filter(Boolean).join(" ")}</p>}
                </div>
              </div>
            )}
            {o.kind === "remove" && (
              <div className="flex items-center gap-2 text-sm text-slate-700">
                <Minus className="h-4 w-4 shrink-0 text-rose-700" aria-label="Remove" />
                <span>
                  Remove <strong>{o.title}</strong> ({fmtRange(o.startDate, o.endDate)})
                </span>
              </div>
            )}
            {(o.kind === "remove_block" || o.kind === "add_block") && (
              <div className="flex items-center gap-2 text-sm text-slate-700">
                <Plane className={`h-4 w-4 shrink-0 ${o.kind === "add_block" ? "text-amber-700" : "text-rose-700"}`} aria-hidden />
                <span>
                  {o.kind === "add_block" ? "Add time away: " : "Remove time away: "}
                  <strong>{o.title}</strong> ({fmtRange(o.startDate, o.endDate)})
                </span>
              </div>
            )}
            {o.kind === "preferences" && (
              <div className="flex gap-2 text-sm text-slate-700">
                <Settings2 className="mt-0.5 h-4 w-4 shrink-0 text-fjord-700" aria-label="Preferences" />
                <ul>{o.summary.map((s, j) => <li key={j}>{s}</li>)}</ul>
              </div>
            )}
          </li>
        ))}
      </ul>
      {!!p.rejected.length && (
        <div className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
          <p className="font-semibold">Not included</p>
          <ul className="list-disc pl-4">{p.rejected.map((r, i) => <li key={i}>{r}</li>)}</ul>
        </div>
      )}
      {!!p.warnings.length && (
        <ul className="mt-2 list-disc pl-4 text-xs text-slate-500">
          {p.warnings.slice(0, 5).map((w, i) => <li key={i}>{w}</li>)}
        </ul>
      )}
      <div className="mt-3 flex items-center gap-2">
        {state === "pending" || !state ? (
          <>
            <button type="button" className={`${btn.primary} px-4 py-2`} disabled={busy} onClick={onApprove}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />} Approve
            </button>
            <button type="button" className={`${btn.secondary} px-4 py-2`} disabled={busy} onClick={onReject}>
              Reject
            </button>
          </>
        ) : (
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${state === "approved" ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700"}`}>
            {state === "approved" ? "Approved and applied" : "Rejected"}
          </span>
        )}
      </div>
    </div>
  );
}

export function AssistantPanel({ childId, nickname, configured, demo }: { childId: number; nickname: string; configured: boolean; demo: boolean }) {
  const storageKey = `sp-assistant-${childId}`;
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [thinking, startThinking] = useTransition();
  const [applying, setApplying] = useState<number | null>(null);
  const [added, setAdded] = useState<Set<number>>(new Set());
  const endRef = useRef<HTMLDivElement>(null);

  // Conversazione conservata per la sessione del browser (non sul server), caricata alla prima apertura.
  const loaded = useRef(false);
  function openPanel() {
    if (!loaded.current) {
      loaded.current = true;
      try {
        const saved = sessionStorage.getItem(storageKey);
        if (saved) setTurns(JSON.parse(saved));
      } catch {}
    }
    setOpen(true);
  }
  useEffect(() => {
    if (!loaded.current) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(turns.slice(-40)));
    } catch {}
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns, storageKey, thinking, open]);

  function send(message: string) {
    const m = message.trim();
    if (!m || thinking) return;
    const next: ChatTurn[] = [...turns, { role: "user", content: m }];
    setTurns(next);
    setText("");
    setError(null);
    setNote(null);
    startThinking(async () => {
      const r = await sendAssistantMessage(childId, next);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setTurns((t) => [...t, { role: "assistant", content: r.reply, activities: r.activities, proposal: r.proposal ?? undefined, proposalState: r.proposal ? "pending" : undefined }]);
    });
  }

  async function decide(i: number, approve: boolean) {
    const p = turns[i].proposal;
    if (!p) return;
    if (!approve) {
      setTurns((t) => t.map((x, j) => (j === i ? { ...x, proposalState: "rejected" } : x)));
      return;
    }
    setApplying(i);
    setNote(null);
    try {
      const r = await applyAssistantProposal(childId, p);
      setNote(r.message);
      if (r.ok) setTurns((t) => t.map((x, j) => (j === i ? { ...x, proposalState: "approved" } : x)));
    } catch {
      setNote("Could not apply the changes. Please try again.");
    } finally {
      setApplying(null);
    }
  }

  async function addOne(a: ActivityCard) {
    const r = await addToPlan(childId, a.sessionId, a.replaces?.[0]?.sessionId ?? null);
    setNote(r?.message ?? null);
    if (r?.ok) setAdded((s) => new Set(s).add(a.sessionId));
  }

  return (
    <>
      <button type="button" onClick={openPanel} className={btn.accent} data-testid="assistant-open">
        <Sparkles className="h-4 w-4" aria-hidden /> Plan with AI
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/20" onClick={() => setOpen(false)}>
          <aside
            role="dialog"
            aria-label={`Planning assistant for ${nickname}`}
            className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            data-testid="assistant-panel"
          >
            <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <p className="flex items-center gap-1.5 text-base font-semibold text-slate-900">
                  <Sparkles className="h-4 w-4 text-sand-500" aria-hidden /> Planning assistant
                </p>
                <p className="text-xs text-slate-500">
                  For {nickname}. Suggests real activities; nothing changes until you approve.{demo ? " Demo summer: registrations are simulated." : ""}
                </p>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {!configured && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">The AI assistant isn&apos;t configured on this server.</p>}
              {configured && !turns.length && (
                <div>
                  <p className="text-sm text-slate-700">Tell me what {nickname} enjoys, or what you need help with. For example:</p>
                  <div className="mt-3 flex flex-col gap-2">
                    {starters(nickname).map((s) => (
                      <button key={s} type="button" onClick={() => send(s)} className="rounded-xl border border-slate-200 px-3 py-2 text-left text-sm text-slate-700 transition hover:border-fjord-300 hover:bg-fjord-50">
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {turns.map((t, i) =>
                t.role === "user" ? (
                  <div key={i} className="flex justify-end">
                    <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-fjord-700 px-3.5 py-2 text-sm text-white">{t.content}</p>
                  </div>
                ) : (
                  <div key={i} className="space-y-2" data-testid="assistant-message">
                    <div className="max-w-[92%] rounded-2xl rounded-bl-md bg-slate-100 px-3.5 py-2 text-sm text-slate-800">
                      <RichText text={t.content} />
                    </div>
                    {!!t.activities?.length && (
                      <div className="space-y-2">
                        {t.activities.map((a) => (
                          <ActivityRow
                            key={a.sessionId}
                            a={a}
                            action={
                              added.has(a.sessionId) ? (
                                <span className="text-xs font-medium text-emerald-700">Added</span>
                              ) : (a.replaces?.length ?? 0) > 1 ? (
                                <span className="max-w-20 text-right text-[11px] text-slate-500">Overlaps {a.replaces!.length} suggestions</span>
                              ) : (
                                <button
                                  type="button"
                                  className={btn.small}
                                  onClick={() => addOne(a)}
                                  title={a.replaces?.length ? `Replace “${a.replaces[0].title}” with this` : "Add as a suggestion to the calendar"}
                                >
                                  <Plus className="h-3.5 w-3.5" aria-hidden /> {a.replaces?.length ? "Swap" : "Add"}
                                </button>
                              )
                            }
                          />
                        ))}
                      </div>
                    )}
                    {t.proposal && <ProposalCard p={t.proposal} state={t.proposalState} busy={applying === i} onApprove={() => decide(i, true)} onReject={() => decide(i, false)} />}
                  </div>
                ),
              )}
              {thinking && (
                <p className="flex items-center gap-2 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Looking at {nickname}&apos;s summer…
                </p>
              )}
              {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
              {note && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900" role="status">{note}</p>}
              <div ref={endRef} />
            </div>

            <form
              className="flex items-end gap-2 border-t border-slate-200 px-4 py-3"
              onSubmit={(e) => {
                e.preventDefault();
                send(text);
              }}
            >
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send(text);
                  }
                }}
                rows={2}
                maxLength={2000}
                disabled={!configured}
                placeholder={`What does ${nickname} like?`}
                className="block flex-1 resize-none rounded-xl border-0 bg-white px-3.5 py-2.5 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:ring-fjord-600"
                aria-label="Message"
              />
              <button type="submit" className={`${btn.primary} h-10 w-10 p-0`} disabled={!configured || thinking || !text.trim()} aria-label="Send">
                <Send className="h-4 w-4" aria-hidden />
              </button>
            </form>
            {!!turns.length && (
              <button type="button" className="pb-2 text-xs text-slate-400 hover:text-slate-600" onClick={() => { setTurns([]); setNote(null); setError(null); }}>
                Start a new conversation
              </button>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
