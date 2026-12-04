"use client";
/**
 * Registration flow on an activity page (REG-1..REG-6):
 *  1. "Register on the provider's site" opens the official page in a new tab and records only the click.
 *  2. Back on Sumarplan, one click ("I registered") marks the session registered → locked in the calendar.
 * Nothing here claims that a registration happened through Sumarplan.
 * In the historical demo the link opens last summer's page and registration is simulated.
 */
import { createContext, useContext, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarPlus, Check, ExternalLink, Lock, Plus } from "lucide-react";
import { recordRegistrationClick, setSessionStatus } from "@/app/actions";
import type { PersonalStatus } from "@/lib/domain/status";
import { btn } from "@/components/ui";

type Kid = { id: number; nickname: string };
type StatusRow = { childId: number; sessionId: number; status: PersonalStatus; locked: boolean };
export type SessionOption = { id: number; label: string; schedulable: boolean; registrationUrl: string | null };

type Ctx = {
  kids: Kid[];
  childId: number | null;
  setChildId: (id: number) => void;
  statuses: StatusRow[];
  setStatus: (sessionId: number, status: PersonalStatus | "remove") => void;
  pending: boolean;
  demo: boolean;
  /** Last message from the server (e.g. "Registered … 1 suggestion at the same time was removed.") */
  message: string | null;
};
const C = createContext<Ctx | null>(null);
const useCtx = () => useContext(C)!;

export function CourseActionsProvider({ kids, statuses: initial, demo, children }: { kids: Kid[]; statuses: StatusRow[]; demo: boolean; children: React.ReactNode }) {
  const [childId, setChildId] = useState<number | null>(kids[0]?.id ?? null);
  const [statuses, setStatuses] = useState(initial);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const router = useRouter();
  const setStatus = (sessionId: number, status: PersonalStatus | "remove") =>
    start(async () => {
      if (!childId) return;
      const r = await setSessionStatus(childId, sessionId, status);
      setMessage(r?.message ?? null);
      if (r?.ok) {
        setStatuses((xs) => [
          ...xs.filter((x) => !(x.childId === childId && x.sessionId === sessionId)),
          ...(status === "remove" ? [] : [{ childId, sessionId, status, locked: status === "registered" }]),
        ]);
        router.refresh();
      }
    });
  return <C.Provider value={{ kids, childId, setChildId, statuses, setStatus, pending, demo, message }}>{children}</C.Provider>;
}

export function ChildPicker() {
  const { kids, childId, setChildId } = useCtx();
  if (kids.length < 2) return null;
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Which child?">
      {kids.map((k) => (
        <button
          key={k.id}
          type="button"
          role="radio"
          aria-checked={k.id === childId}
          onClick={() => setChildId(k.id)}
          className={`rounded-full px-3 py-1.5 text-sm font-medium ring-1 ring-inset ${k.id === childId ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-700 ring-slate-300"}`}
        >
          {k.nickname}
        </button>
      ))}
    </div>
  );
}

/** Per-session buttons in the session list. */
export function SessionButtons({ session }: { session: SessionOption }) {
  const { kids, childId, statuses, setStatus, pending } = useCtx();
  if (!kids.length || !childId) return null;
  const kid = kids.find((k) => k.id === childId)!;
  const st = statuses.find((s) => s.childId === childId && s.sessionId === session.id);
  if (st?.status === "registered")
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-800">
        <Lock className="h-3.5 w-3.5" aria-hidden /> Registered{kids.length > 1 ? ` · ${kid.nickname}` : ""}
      </span>
    );
  if (st?.status === "planned")
    return (
      <span className="inline-flex items-center gap-2">
        <span className="inline-flex items-center gap-1 text-sm font-medium text-fjord-700">
          <Check className="h-4 w-4" aria-hidden /> In {kid.nickname}’s summer
        </span>
        <button type="button" disabled={pending} onClick={() => setStatus(session.id, "remove")} className="text-xs text-slate-500 underline hover:text-slate-800">
          Remove
        </button>
      </span>
    );
  if (st?.status === "waitlisted") return <span className="text-sm font-medium text-orange-700">On the waitlist</span>;
  if (!session.schedulable) return <span className="text-xs text-slate-500">Dates or hours not published</span>;
  return (
    <button type="button" disabled={pending} onClick={() => setStatus(session.id, "planned")} className={btn.small}>
      <Plus className="h-3.5 w-3.5" aria-hidden /> Add to {kid.nickname}’s summer
    </button>
  );
}

/** The main call to action: register with the provider, then confirm with one click. */
export function RegisterCard({ sessions, courseUrl, season, planHref }: { sessions: SessionOption[]; courseUrl: string | null; season: number; planHref: string }) {
  const { kids, childId, statuses, setStatus, pending, demo, message } = useCtx();
  const [asking, setAsking] = useState(false);
  const [sessionId, setSessionId] = useState<number | null>(() => {
    const planned = statuses.find((s) => s.childId === childId && s.status === "planned");
    return planned?.sessionId ?? sessions[0]?.id ?? null;
  });
  const selected = sessions.find((s) => s.id === sessionId) ?? null;
  const url = selected?.registrationUrl ?? courseUrl;
  const kid = kids.find((k) => k.id === childId);
  const st = statuses.find((s) => s.childId === childId && s.sessionId === sessionId);

  const onOpen = () => {
    if (childId && sessionId) recordRegistrationClick(childId, sessionId);
    setAsking(true);
  };

  return (
    <div className="space-y-4">
      <ChildPicker />
      {sessions.length > 1 && (
        <label className="block">
          <span className="text-xs font-medium text-slate-500">Session</span>
          <select className="mt-1 block w-full rounded-xl border-0 py-2.5 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-fjord-600" value={sessionId ?? ""} onChange={(e) => setSessionId(Number(e.target.value))}>
            {sessions.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
      )}

      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={demo ? undefined : onOpen}
          className={`${demo ? btn.secondary : btn.primary} w-full py-3 text-base`}
        >
          {demo ? `View the original ${season} page` : "Register on the provider’s site"} <ExternalLink className="h-4 w-4" aria-hidden />
        </a>
      ) : (
        <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-600">The provider hasn’t published a registration link.</p>
      )}
      {demo && <p className="text-xs text-amber-800">Last summer’s activity – it can’t be booked. Try the rest of the flow below.</p>}

      {!kids.length ? (
        <Link href={planHref} className={`${btn.secondary} w-full`}>
          <CalendarPlus className="h-4 w-4" aria-hidden /> Plan your summer to keep track
        </Link>
      ) : st?.status === "registered" ? (
        <div className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900">
          <p className="flex items-center gap-1.5 font-semibold"><Lock className="h-4 w-4" aria-hidden /> {demo ? "Registered (demo)" : "Registered"}</p>
          <p className="mt-1">{message && message.startsWith("Registered") || message?.startsWith("Marked") ? message : selected?.schedulable === false ? "The provider hasn’t published the dates or hours, so it can’t be shown in the calendar yet." : `Locked in ${kid?.nickname}’s calendar.`}</p>
          <div className="mt-3 flex gap-3">
            <Link href={`/summer?child=${childId}`} className="font-semibold underline">Open calendar</Link>
            <button type="button" disabled={pending} onClick={() => setStatus(sessionId!, "planned")} className="text-emerald-800/80 underline">Undo registration</button>
          </div>
        </div>
      ) : (demo || asking) && sessionId ? (
        <div className="rounded-2xl bg-fjord-50 p-4">
          <p className="text-sm font-semibold text-fjord-950">{demo ? "Try it: mark as registered" : "Did you complete the registration?"}</p>
          <p className="mt-0.5 text-xs text-fjord-800">
            {demo ? "In the demo, nothing is booked – it’s locked in the calendar like a real registration." : "Registration happens on the provider’s site. Tell us when it’s done and we’ll lock it in your calendar."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={pending} onClick={() => setStatus(sessionId, "registered")} className={btn.primary}>
              <Check className="h-4 w-4" aria-hidden /> {kids.length > 1 ? `${kid?.nickname} is registered` : "Yes, I registered"}
            </button>
            {!demo && (
              <button type="button" disabled={pending} onClick={() => setStatus(sessionId, "waitlisted")} className={btn.secondary}>
                On the waitlist
              </button>
            )}
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setAsking(true)} className="w-full text-center text-sm font-medium text-fjord-700 hover:underline">
          Already registered? Mark it here
        </button>
      )}
    </div>
  );
}
