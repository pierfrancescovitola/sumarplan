import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { BellRing, Heart, LayoutGrid, Table2 } from "lucide-react";
import { catalogueStatuses, getSeasonMode } from "@/lib/season";
import { listCourses } from "@/lib/queries";
import { getSavedCourseIds } from "@/app/actions";
import { describeEligibility } from "@/lib/domain/eligibility";
import { englishName } from "@/i18n/sourceText";
import { EmptyState, StatusPill, btn } from "@/components/ui";
import { CourseCard, priceRange } from "@/components/courses/CourseCard";
import { SaveButton } from "@/components/courses/SaveButton";
import * as fmt from "@/lib/format";

export const metadata: Metadata = { title: "Saved" };

export default async function SavedPage(props: PageProps<"/saved">) {
  await connection();
  const sp = await props.searchParams;
  const compare = sp.view === "compare";
  const mode = await getSeasonMode();
  const ids = await getSavedCourseIds();
  const rows = ids.length ? (await listCourses({ statuses: catalogueStatuses(mode), season: mode.season, historicalMode: mode.historical })).filter((r) => ids.includes(r.course.id)) : [];

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">Summer {mode.season}{mode.historical ? " demo" : ""}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-900 sm:text-[2rem]">Saved activities</h1>
        </div>
        {rows.length > 1 && (
          <div className="inline-flex rounded-full bg-white p-1 ring-1 ring-slate-200" role="tablist">
            <Link href="/saved" role="tab" aria-selected={!compare} className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium ${!compare ? "bg-slate-900 text-white" : "text-slate-600"}`}>
              <LayoutGrid className="h-4 w-4" aria-hidden /> Cards
            </Link>
            <Link href="/saved?view=compare" role="tab" aria-selected={compare} className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium ${compare ? "bg-slate-900 text-white" : "text-slate-600"}`}>
              <Table2 className="h-4 w-4" aria-hidden /> Compare
            </Link>
          </div>
        )}
      </div>

      {!rows.length ? (
        <EmptyState icon={Heart} title="Nothing saved yet" action={<Link href="/courses" className={btn.primary}>Explore activities</Link>}>
          Tap the heart on any activity to keep it here while you decide.
        </EmptyState>
      ) : compare ? (
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[820px] border-separate border-spacing-0 overflow-hidden rounded-3xl bg-white text-left text-sm ring-1 ring-slate-200">
            <thead className="bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                {["Activity", "Ages", "Dates", "Hours", "Where", "Price", "Registration", ""].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.course.id} className="align-top [&>td]:border-t [&>td]:border-slate-100">
                  <td className="px-4 py-3">
                    <Link href={`/courses/${r.course.id}`} className="font-semibold text-slate-900 hover:text-fjord-700">{r.course.name}</Link>
                    {englishName(r.course) && <p className="text-xs text-slate-500">{englishName(r.course)}</p>}
                    <p className="text-xs text-slate-500">{r.provider.name}</p>
                  </td>
                  <td className="px-4 py-3">{describeEligibility(r.course) ?? "—"}</td>
                  <td className="px-4 py-3">{r.firstDate ? fmt.dateRange(r.firstDate, r.lastDate) : "—"}<p className="text-xs text-slate-500">{r.sessionCount} session{r.sessionCount === 1 ? "" : "s"}</p></td>
                  <td className="px-4 py-3">{r.times.slice(0, 2).join(", ") || "—"}</td>
                  <td className="px-4 py-3">{r.course.municipality ?? "—"}</td>
                  <td className="px-4 py-3 font-medium">{priceRange(r.minPrice, r.maxPrice)}</td>
                  <td className="px-4 py-3"><StatusPill status={r.status} /></td>
                  <td className="px-4 py-3"><SaveButton courseId={r.course.id} saved /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {rows.map((r, i) => <CourseCard key={r.course.id} row={r} saved eager={i < 4} />)}
        </div>
      )}

      {rows.length > 0 && !mode.historical && (
        <Link href="/notifications/settings" className="flex items-center gap-3 rounded-2xl bg-white p-4 text-sm text-slate-700 ring-1 ring-slate-200 hover:ring-slate-300">
          <BellRing className="h-5 w-5 text-fjord-600" aria-hidden />
          <span className="flex-1">We’ll alert you when registration opens or a deadline is near – when the provider publishes those dates.</span>
          <span className="font-semibold text-fjord-700">Alert settings</span>
        </Link>
      )}
    </div>
  );
}
