/** Registration bookkeeping shared by Server Actions and tests. */
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { toMinutes } from "@/lib/domain/dates";

/**
 * When a session is confirmed, suggestions (never other confirmed activities) that overlap it in
 * time are removed so the calendar shows no duplicate or double-booked entries. Returns the count.
 */
export async function removeClashingSuggestions(childId: number, sessionId: number): Promise<number> {
  const db = await getDb();
  const [s] = await db.select().from(schema.sessions).where(eq(schema.sessions.id, sessionId));
  if (!s?.startDate || !s.endDate || !s.startTime || !s.endTime) return 0;
  const rows = await db
    .select({ id: schema.childSessions.id, s: schema.sessions })
    .from(schema.childSessions)
    .innerJoin(schema.sessions, eq(schema.sessions.id, schema.childSessions.sessionId))
    .where(and(eq(schema.childSessions.childId, childId), inArray(schema.childSessions.status, ["planned", "waitlisted"])));
  const wd = (x: { weekdays: number[] | null }) => (x.weekdays?.length ? x.weekdays : [1, 2, 3, 4, 5]);
  const clash = rows.filter(({ s: o }) => {
    if (o.id === sessionId || !o.startDate || !o.endDate || !o.startTime || !o.endTime) return false;
    if (o.startDate > s.endDate! || o.endDate < s.startDate!) return false;
    if (!wd(o).some((d) => wd(s).includes(d))) return false;
    return toMinutes(o.startTime) < toMinutes(s.endTime!) && toMinutes(s.startTime!) < toMinutes(o.endTime);
  });
  if (clash.length) await db.delete(schema.childSessions).where(inArray(schema.childSessions.id, clash.map((c) => c.id)));
  return clash.length;
}

