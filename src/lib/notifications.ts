/**
 * In-app notifications (NOT-2). Delivery channels other than in-app (email, push, SMS) can be
 * added by implementing NotificationChannel and registering it in `channels`.
 */
import { eq } from "drizzle-orm";
import { getDb, schema, type DB } from "@/db";

export type NotificationKind =
  | "registration_opening"
  | "registration_deadline"
  | "spot_available"
  | "course_changed"
  | "course_cancelled"
  | "new_match"
  | "uncovered_weeks";

export type NewNotification = {
  householdId: number;
  childId?: number | null;
  kind: NotificationKind;
  title: string;
  body: string;
  link?: string | null;
  /** Prevents sending the same notification twice (e.g. per session + change). */
  dedupeKey: string;
};

export interface NotificationChannel {
  name: string;
  send(n: NewNotification): Promise<void>;
}

const inApp: NotificationChannel = {
  name: "in_app",
  async send() {
    /* stored in the notifications table by notify() itself */
  },
};

export const channels: NotificationChannel[] = [inApp];

/**
 * Alert types parents can switch on/off (in-app). `status` is shown honestly in the settings:
 *  - active:  the job that sends it runs and has been tested
 *  - limited: works, but only for the few providers that publish the information
 *  - soon:    designed, not built – cannot be switched on
 * Email delivery is not implemented; the settings show it as "coming soon".
 */
export const ALERT_TYPES = [
  { key: "registration_opening", label: "Registration opens", description: "For activities you saved or planned, when the provider has published an opening date.", status: "active" },
  { key: "registration_deadline", label: "Registration deadline is near", description: "Two days before a published registration deadline.", status: "active" },
  { key: "spot_available", label: "Places become available", description: "When a sold-out or waitlisted session you follow opens up again.", status: "limited" },
  { key: "course_changed", label: "Important changes", description: "New dates, times or price, or a cancelled session.", status: "active" },
  { key: "new_match", label: "New activities for your children", description: "When providers publish activities that match your children's interests.", status: "soon" },
  { key: "uncovered_weeks", label: "Weekly summary of open weeks", description: "A Monday reminder about summer weeks with nothing planned.", status: "active" },
] as const;

export type AlertKey = (typeof ALERT_TYPES)[number]["key"];

/** Which preference controls a notification kind. */
export function alertKeyFor(kind: NotificationKind): AlertKey {
  return kind === "course_cancelled" ? "course_changed" : kind;
}

export function alertEnabled(prefs: Record<string, boolean> | null | undefined, kind: NotificationKind): boolean {
  const key = alertKeyFor(kind);
  if (ALERT_TYPES.find((a) => a.key === key)?.status === "soon") return false;
  return prefs?.[key] !== false;
}

/** Returns true when a new notification was created (false if deduplicated). */
export async function notify(n: NewNotification, db?: DB): Promise<boolean> {
  const d = db ?? (await getDb());
  const [hh] = await d.select({ prefs: schema.households.alertPrefs }).from(schema.households).where(eq(schema.households.id, n.householdId));
  if (!alertEnabled(hh?.prefs, n.kind)) return false; // the parent switched this alert off
  const inserted = await d
    .insert(schema.notifications)
    .values({
      householdId: n.householdId,
      childId: n.childId ?? null,
      kind: n.kind,
      title: n.title,
      body: n.body,
      link: n.link ?? null,
      dedupeKey: n.dedupeKey,
    })
    .onConflictDoNothing({ target: schema.notifications.dedupeKey })
    .returning({ id: schema.notifications.id });
  if (!inserted.length) return false;
  for (const c of channels) await c.send(n);
  return true;
}
