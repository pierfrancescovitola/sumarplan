/**
 * The registration status a parent sees, derived only from what the provider published
 * (session availability and registration dates). Never inferred: no data → "Availability unknown".
 */
import type { Availability } from "./status";

export type RegistrationState = "open" | "soon" | "sold_out" | "closed" | "unknown" | "cancelled" | "archived";

export type RegistrationStatus = { state: RegistrationState; label: string; detail?: string };

type SessionLike = {
  availability: Availability;
  capacityRemaining?: number | null;
  registrationOpensAt?: Date | string | null;
};

const SHORT = (d: Date) => d.toLocaleDateString("en-GB", { timeZone: "Atlantic/Reykjavik", day: "numeric", month: "short" });

export function sessionStatus(s: SessionLike, opts: { archivedSeason?: number | null; now?: Date } = {}): RegistrationStatus {
  if (opts.archivedSeason) return { state: "archived", label: `Summer ${opts.archivedSeason} · archived` };
  const now = opts.now ?? new Date();
  const opens = s.registrationOpensAt ? new Date(s.registrationOpensAt) : null;
  switch (s.availability) {
    case "open":
      return { state: "open", label: "Registration open" };
    case "limited":
      return { state: "open", label: s.capacityRemaining != null ? `Open · ${s.capacityRemaining} places left` : "Open · few places left" };
    case "not_yet_open":
      return { state: "soon", label: opens && opens > now ? `Opens ${SHORT(opens)}` : "Opening soon" };
    case "waitlist":
      return { state: "sold_out", label: "Sold out · waitlist" };
    case "sold_out":
      return { state: "sold_out", label: "Sold out" };
    case "closed":
      return { state: "closed", label: "Registration closed" };
    case "cancelled":
      return { state: "cancelled", label: "Cancelled" };
    default:
      if (opens && opens > now) return { state: "soon", label: `Opens ${SHORT(opens)}` };
      return { state: "unknown", label: "Availability unknown" };
  }
}

const RANK: RegistrationState[] = ["open", "soon", "unknown", "sold_out", "closed", "cancelled"];

/** Best status across a course's sessions (a course is "open" if any session is). */
export function courseStatus(
  sessions: SessionLike[],
  opts: { archivedSeason?: number | null; cancelled?: boolean; now?: Date } = {},
): RegistrationStatus {
  if (opts.archivedSeason) return { state: "archived", label: `Summer ${opts.archivedSeason} · archived` };
  if (opts.cancelled) return { state: "cancelled", label: "Cancelled" };
  if (!sessions.length) return { state: "unknown", label: "Availability unknown" };
  const all = sessions.map((s) => sessionStatus(s, opts));
  all.sort((a, b) => RANK.indexOf(a.state) - RANK.indexOf(b.state));
  return all[0];
}

/** Best of several statuses, by the same ranking as courseStatus (used for grouped activities). */
export function bestStatus(statuses: RegistrationStatus[]): RegistrationStatus {
  const rank = (s: RegistrationStatus) => (s.state === "archived" ? -1 : RANK.indexOf(s.state));
  return [...statuses].sort((a, b) => rank(a) - rank(b))[0] ?? { state: "unknown", label: "Availability unknown" };
}

export function isUnavailable(st: RegistrationStatus): boolean {
  return st.state === "sold_out" || st.state === "closed" || st.state === "cancelled";
}
