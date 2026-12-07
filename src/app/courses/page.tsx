import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Archive, BellRing, SearchX } from "lucide-react";
import { catalogueStatuses, getSeasonMode } from "@/lib/season";
import { listActivities, listMunicipalities } from "@/lib/queries";
import { isGroup } from "@/lib/domain/groups";
import { getSavedCourseIds, setSeason } from "@/app/actions";
import { EmptyState, btn } from "@/components/ui";
import { CourseCard, savedState } from "@/components/courses/CourseCard";
import { ExploreFilters } from "@/components/courses/ExploreFilters";
import { summerWeeks } from "@/lib/format";

export const metadata: Metadata = { title: "Explore activities" };

export default async function CoursesPage(props: PageProps<"/courses">) {
  await connection();
  const sp = await props.searchParams;
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]) as string | undefined;
  const mode = await getSeasonMode();
  const ageRaw = one("age");
  const age = ageRaw && /^\d+$/.test(ageRaw) ? Number(ageRaw) : undefined;
  const group = one("group");
  const week = one("week");
  const weeks = summerWeeks(mode.season);
  const values = { q: one("q")?.slice(0, 80), group: isGroup(group) ? group : undefined, age: age ? String(age) : undefined, area: one("area") || one("municipality"), week: weeks.some((w) => w.value === week) ? week : undefined };
  const [rows, municipalities, saved] = await Promise.all([
    listActivities({
      q: values.q || undefined,
      group: values.group,
      municipality: values.area || undefined,
      week: values.week,
      age,
      statuses: catalogueStatuses(mode),
      season: mode.season,
      historicalMode: mode.historical,
    }),
    listMunicipalities(),
    getSavedCourseIds(),
  ]);
  const filtered = !!(values.q || values.group || values.age || values.area || values.week);

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm font-medium text-slate-500">
          {mode.historical ? (
            <span className="inline-flex items-center gap-1.5 text-amber-800">
              <Archive className="h-4 w-4" aria-hidden /> Summer {mode.season} demo · last summer’s real activities, not bookable
            </span>
          ) : (
            `Summer ${mode.season}`
          )}
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-900 sm:text-[2rem]">Explore activities</h1>
      </div>

      <ExploreFilters values={values} areas={municipalities} weeks={weeks} season={mode.season} />

      {!rows.length ? (
        filtered ? (
          <EmptyState icon={SearchX} title="Nothing matches those filters" action={<Link href="/courses" className={btn.secondary}>Clear filters</Link>}>
            Try another week, a different area or a wider age.
          </EmptyState>
        ) : (
          <EmptyState
            icon={BellRing}
            title={`Summer ${mode.season} activities aren’t out yet`}
            action={
              <>
                <form action={setSeason}>
                  <input type="hidden" name="next" value="/courses" />
                  <button name="season" value={mode.season - 1} className={btn.primary}>Explore summer {mode.season - 1} (demo)</button>
                </form>
                <Link href="/notifications/settings" className={btn.secondary}>Alert settings</Link>
              </>
            }
          >
            Most providers publish their summer programmes in April–May. Until then, you can try Sumarplan with last summer’s real activities.
          </EmptyState>
        )
      ) : (
        <section aria-label="Results">
          <p className="mb-4 text-sm text-slate-600">
            {rows.length} {rows.length === 1 ? "activity" : "activities"}
          </p>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {rows.map((r, i) => (
              <CourseCard key={r.course.id} row={r} {...savedState(r, saved)} eager={i < 4} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
