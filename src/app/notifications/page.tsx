import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { desc, eq } from "drizzle-orm";
import { AlarmClock, Ban, Bell, CalendarClock, PencilLine, Settings2, Sparkles, Ticket, type LucideIcon } from "lucide-react";
import { getDb, schema } from "@/db";
import { getHousehold } from "@/lib/session";
import { markAllNotificationsRead } from "@/app/actions";
import { EmptyState, btn } from "@/components/ui";
import * as fmt from "@/lib/format";

export const metadata: Metadata = { title: "Alerts" };

const KIND_ICON: Record<string, LucideIcon> = {
  registration_opening: AlarmClock,
  registration_deadline: CalendarClock,
  spot_available: Ticket,
  course_changed: PencilLine,
  course_cancelled: Ban,
  new_match: Sparkles,
  uncovered_weeks: CalendarClock,
};

export default async function NotificationsPage() {
  await connection();
  const hh = await getHousehold();
  const db = await getDb();
  const rows = hh ? await db.select().from(schema.notifications).where(eq(schema.notifications.householdId, hh.id)).orderBy(desc(schema.notifications.createdAt)).limit(100) : [];
  const unread = rows.filter((r) => !r.readAt).length;
  const now = new Date();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-end justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-[2rem]">Alerts</h1>
        <div className="flex gap-2">
          {unread > 0 && (
            <form action={markAllNotificationsRead}>
              <button className={btn.secondary}>Mark all read</button>
            </form>
          )}
          <Link href="/notifications/settings" className={btn.secondary}>
            <Settings2 className="h-4 w-4" aria-hidden /> Settings
          </Link>
        </div>
      </div>
      {!rows.length ? (
        <EmptyState icon={Bell} title="You’re all caught up" action={<Link href="/notifications/settings" className={btn.secondary}>Choose your alerts</Link>}>
          Save or plan activities and we’ll let you know when registration opens, a deadline is near or something changes.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200">
          {rows.map((n) => {
            const I = KIND_ICON[n.kind] ?? Bell;
            return (
              <li key={n.id} className={`flex gap-4 p-4 sm:p-5 ${n.readAt ? "" : "bg-fjord-50/50"}`}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-fjord-700 ring-1 ring-slate-200">
                  <I className="h-5 w-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900">{n.title}</p>
                  <p className="text-sm text-slate-700">{n.body}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {fmt.ago(n.createdAt, now)}
                    {n.link && (
                      <>
                        {" · "}
                        <Link href={n.link as never} className="font-semibold text-fjord-700 hover:underline">Open</Link>
                      </>
                    )}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
