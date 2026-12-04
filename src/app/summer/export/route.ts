import { getHousehold } from "@/lib/session";
import { getSeasonMode } from "@/lib/season";
import { loadFamilyCalendar } from "@/lib/planner/family";
import { buildIcs, type ExportEvent } from "@/lib/calendarExport";

/** GET /summer/export[?child=ID] → .ics with the household's confirmed (registered) activities. */
export async function GET(request: Request) {
  const hh = await getHousehold();
  if (!hh) return new Response("No calendar yet.", { status: 404 });
  const { season, historical } = await getSeasonMode();
  const only = Number(new URL(request.url).searchParams.get("child")) || null;
  const fam = await loadFamilyCalendar(hh.id, season);
  const kids = fam.children.filter((c) => !only || c.id === only);
  const events: ExportEvent[] = kids.flatMap((k) =>
    k.items
      .filter((i) => i.status === "registered")
      .map((i) => ({
        uid: `${k.id}-${i.key}`,
        title: i.title,
        childName: fam.children.length > 1 ? k.nickname : undefined,
        startDate: i.startDate,
        endDate: i.endDate,
        startTime: i.startTime,
        endTime: i.endTime,
        weekdays: i.weekdays,
        location: i.venue,
        url: i.courseId ? new URL(`/courses/${i.courseId}`, request.url).toString() : null,
        note: [i.provider, historical ? `Summer ${season} demo – not a real booking.` : null].filter(Boolean).join(" · ") || null,
      })),
  );
  const name = `Summer ${season}${kids.length === 1 ? ` – ${kids[0].nickname}` : ""}`;
  return new Response(buildIcs(events, name), {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": `attachment; filename="sumarplan-${season}${kids.length === 1 ? `-${kids[0].id}` : ""}.ics"`,
      "cache-control": "private, no-store",
    },
  });
}
