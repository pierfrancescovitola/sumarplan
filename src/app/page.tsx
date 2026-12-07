import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { and, count, eq } from "drizzle-orm";
import { ArrowRight, Archive, CalendarCheck, Lock, Plane, Search, Sparkles } from "lucide-react";
import { getDb, schema } from "@/db";
import { getHousehold } from "@/lib/session";
import { catalogueStatuses, getSeasonMode } from "@/lib/season";
import { countByGroup, listActivities, listMunicipalities } from "@/lib/queries";
import { GROUPS, GROUP_KEYS, groupOf } from "@/lib/domain/groups";
import { getSavedCourseIds, setSeason } from "@/app/actions";
import { GroupTile, btn } from "@/components/ui";
import { CourseCard, savedState } from "@/components/courses/CourseCard";

export default function Home() {
  return (
    <div className="space-y-16 sm:space-y-20">
      <Suspense fallback={<HeroSkeleton />}>
        <Hero />
      </Suspense>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-3xl bg-slate-200/50" />}>
        <Discover />
      </Suspense>
      <Steps />
    </div>
  );
}

async function Hero() {
  await connection();
  const mode = await getSeasonMode();
  const hh = await getHousehold();
  const db = await getDb();
  const [kids] = hh
    ? await db.select({ n: count() }).from(schema.children).where(and(eq(schema.children.householdId, hh.id), eq(schema.children.season, mode.season)))
    : [{ n: 0 }];
  const hasPlan = Number(kids?.n ?? 0) > 0;
  const areas = await listMunicipalities();

  return (
    <section className="grid items-center gap-10 lg:grid-cols-[1.1fr_1fr]">
      <div>
        {mode.historical && (
          <p className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
            <Archive className="h-3.5 w-3.5" aria-hidden /> Summer {mode.season} demo · real activities from last summer
          </p>
        )}
        <h1 className="text-4xl font-semibold leading-[1.08] tracking-tight text-slate-900 sm:text-6xl">
          Your children’s summer, <span className="text-fjord-700">sorted.</span>
        </h1>
        <p className="mt-5 max-w-xl text-lg text-slate-600">
          Find activities near you, build a plan around work and holidays, and keep every registration in one calendar.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={hasPlan ? "/summer" : "/plan"} className={`${btn.primary} px-6 py-3 text-base`}>
            {hasPlan ? "Open my summer" : "Plan your summer"} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
          <Link href="/courses" className={`${btn.secondary} px-6 py-3 text-base`}>
            Browse activities
          </Link>
        </div>

        <form action="/courses" className="mt-10 flex max-w-xl flex-col gap-2 rounded-3xl bg-white p-2 shadow-lg shadow-slate-200/60 ring-1 ring-slate-200 sm:flex-row sm:items-center sm:rounded-full">
          <label className="flex flex-1 flex-col px-4 py-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Interest</span>
            <select name="group" className="-ml-1 border-0 bg-transparent p-0 pl-1 text-sm text-slate-900 focus:ring-0">
              <option value="">Anything</option>
              {GROUP_KEYS.map((g) => <option key={g} value={g}>{GROUPS[g].label}</option>)}
            </select>
          </label>
          <span className="hidden h-8 w-px bg-slate-200 sm:block" />
          <label className="flex flex-col px-4 py-1.5 sm:w-28">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Age</span>
            <select name="age" className="-ml-1 border-0 bg-transparent p-0 pl-1 text-sm text-slate-900 focus:ring-0">
              <option value="">Any</option>
              {Array.from({ length: 14 }, (_, i) => i + 3).map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </label>
          <span className="hidden h-8 w-px bg-slate-200 sm:block" />
          <label className="flex flex-1 flex-col px-4 py-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Where</span>
            <select name="area" className="-ml-1 border-0 bg-transparent p-0 pl-1 text-sm text-slate-900 focus:ring-0">
              <option value="">Anywhere</option>
              {areas.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
          <button className="flex items-center justify-center gap-2 rounded-full bg-fjord-700 px-5 py-3 text-sm font-semibold text-white hover:bg-fjord-800" aria-label="Search activities">
            <Search className="h-4 w-4" aria-hidden />
            <span className="sm:sr-only">Search</span>
          </button>
        </form>
      </div>
      <PlanPreview />
    </section>
  );
}

/** Illustration of the product (not real data): a week of a family summer calendar. */
function PlanPreview() {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  return (
    <div aria-hidden className="relative hidden select-none lg:block">
      <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-br from-fjord-100 via-sand-50 to-white" />
      <div className="rounded-3xl bg-white p-5 shadow-xl shadow-slate-300/40 ring-1 ring-slate-200">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-slate-900">Week of 15 June</p>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">Fully covered</span>
        </div>
        <div className="mt-4 grid grid-cols-[64px_repeat(5,1fr)] gap-1.5 text-[11px] text-slate-400">
          <span />
          {days.map((d) => <span key={d} className="text-center">{d}</span>)}
        </div>
        {[
          { kid: "Emma", bars: [{ c: "col-span-5 bg-sky-600 text-white", t: "Football camp", lock: true }] },
          { kid: "Óli", bars: [{ c: "col-span-3 bg-rose-50 text-rose-900 ring-1 ring-rose-300", t: "Art workshop", lock: false }, { c: "col-span-2 bg-amber-100 text-amber-900", t: "Grandparents", lock: false }] },
        ].map((r) => (
          <div key={r.kid} className="mt-2 grid grid-cols-[64px_repeat(5,1fr)] items-center gap-1.5">
            <span className="text-xs font-medium text-slate-600">{r.kid}</span>
            {r.bars.map((b) => (
              <span key={b.t} className={`flex h-9 items-center gap-1 truncate rounded-lg px-2 text-xs font-medium ${b.c}`}>
                {b.lock && <Lock className="h-3 w-3" />}
                {b.t}
              </span>
            ))}
          </div>
        ))}
        <div className="mt-5 flex items-center gap-2 rounded-2xl bg-slate-50 p-3 text-xs text-slate-600">
          <Sparkles className="h-4 w-4 text-fjord-600" /> 2 activities match Óli’s interests next week
        </div>
      </div>
      <div className="absolute -bottom-6 -left-8 flex items-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm font-medium text-slate-800 shadow-lg ring-1 ring-slate-200">
        <CalendarCheck className="h-5 w-5 text-emerald-600" /> Registration confirmed
      </div>
    </div>
  );
}

async function Discover() {
  await connection();
  const mode = await getSeasonMode();
  const statuses = catalogueStatuses(mode);
  const [counts, rows, saved] = await Promise.all([
    countByGroup({ statuses, season: mode.season, historicalMode: mode.historical }),
    listActivities({ statuses, season: mode.season, historicalMode: mode.historical }),
    getSavedCourseIds(),
  ]);
  // A varied handful: one dated activity per interest group.
  const featured = GROUP_KEYS.map((g) => rows.find((r) => r.firstDate && groupOf(r.course.category) === g)).filter((r): r is NonNullable<typeof r> => !!r).slice(0, 4);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <>
      {!mode.historical && total < 8 && (
        <section className="flex flex-col gap-4 rounded-3xl bg-amber-50 p-6 ring-1 ring-amber-200 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold text-amber-950">Summer {mode.season} programmes are published in April–May.</p>
            <p className="text-sm text-amber-900">Until then, try everything with last summer’s real activities.</p>
          </div>
          <form action={setSeason}>
            <input type="hidden" name="next" value="/" />
            <button name="season" value={mode.season - 1} className={btn.primary}>Try the {mode.season - 1} demo</button>
          </form>
        </section>
      )}

      <section>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Browse by interest</h2>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {GROUP_KEYS.map((g) => (
            <Link key={g} href={`/courses?group=${g}`} className="group flex flex-col gap-3 rounded-3xl border border-slate-200/80 bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-md">
              <GroupTile group={g} size="lg" />
              <span>
                <span className="block font-semibold text-slate-900 group-hover:text-fjord-700">{GROUPS[g].label}</span>
                <span className="text-sm text-slate-500">{counts[g]} {counts[g] === 1 ? "activity" : "activities"}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {featured.length > 0 && (
        <section>
          <div className="flex items-end justify-between gap-4">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">{mode.historical ? `From summer ${mode.season}` : `Summer ${mode.season}`}</h2>
            <Link href="/courses" className="inline-flex items-center gap-1 text-sm font-semibold text-fjord-700 hover:underline">
              See all {total} <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {featured.map((r) => <CourseCard key={r.course.id} row={r} {...savedState(r, saved)} />)}
          </div>
        </section>
      )}
    </>
  );
}

function Steps() {
  const steps = [
    { icon: Sparkles, title: "Tell us about your kids", body: "Ages, interests and the weeks you need covered." },
    { icon: Plane, title: "Get a plan that fits", body: "Around work hours, trips and your budget." },
    { icon: CalendarCheck, title: "Book with the provider", body: "Mark it registered and it’s locked in your calendar." },
  ];
  return (
    <section className="grid gap-6 rounded-3xl bg-fjord-900 p-8 text-white sm:grid-cols-3 sm:p-10">
      {steps.map((s, i) => (
        <div key={s.title} className="flex gap-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-sand-200">
            <s.icon className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <p className="text-xs font-semibold text-fjord-200">Step {i + 1}</p>
            <p className="font-semibold">{s.title}</p>
            <p className="mt-1 text-sm text-fjord-100">{s.body}</p>
          </div>
        </div>
      ))}
    </section>
  );
}

function HeroSkeleton() {
  return (
    <div className="grid gap-10 lg:grid-cols-2" aria-busy>
      <div className="space-y-4">
        <div className="h-16 w-4/5 animate-pulse rounded-xl bg-slate-200" />
        <div className="h-16 w-3/5 animate-pulse rounded-xl bg-slate-200" />
        <div className="h-6 w-full animate-pulse rounded bg-slate-200/70" />
      </div>
      <div className="hidden h-80 animate-pulse rounded-3xl bg-slate-200/50 lg:block" />
    </div>
  );
}
