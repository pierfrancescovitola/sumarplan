import Link from "next/link";
import { connection } from "next/server";
import { Bell } from "lucide-react";
import { and, count, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getHousehold } from "@/lib/session";

export async function NotificationBell() {
  await connection();
  const hh = await getHousehold();
  let unread = 0;
  if (hh) {
    const db = await getDb();
    const [r] = await db
      .select({ n: count() })
      .from(schema.notifications)
      .where(and(eq(schema.notifications.householdId, hh.id), isNull(schema.notifications.readAt)));
    unread = Number(r?.n ?? 0);
  }
  return (
    <Link href="/notifications" className="relative rounded-full p-2 text-slate-700 hover:bg-slate-100" aria-label={`Alerts${unread ? ` (${unread} unread)` : ""}`}>
      <Bell className="h-5 w-5" aria-hidden />
      {unread > 0 && (
        <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}
