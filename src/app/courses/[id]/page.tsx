import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, CalendarDays, ChevronDown, Clock, Languages, MapPin, Users, Wallet } from "lucide-react";
import { config } from "@/lib/config";
import { getCourse, listActivities, listGroupVariants } from "@/lib/queries";
import { variantLabels } from "@/lib/domain/activityGroups";
import { getChildStatuses, getMyChildrenLite, getSavedCourseIds } from "@/app/actions";
import { catalogueStatuses, modeFor } from "@/lib/season";
import { describeEligibility } from "@/lib/domain/eligibility";
import { categoryName, groupOf } from "@/lib/domain/groups";
import { courseStatus, isUnavailable, sessionStatus } from "@/lib/domain/registration";
import { en, englishName } from "@/i18n/sourceText";
import { Card, GroupTile, StatusPill } from "@/components/ui";
import { CourseActionsProvider, RegisterCard, SessionButtons, type SessionOption } from "@/components/courses/CourseActions";
import { SaveButton } from "@/components/courses/SaveButton";
import { CourseCard, savedState } from "@/components/courses/CourseCard";
import { ReportForm, VerifyNowButton } from "@/components/CourseTools";
import * as fmt from "@/lib/format";

export async function generateMetadata(props: PageProps<"/courses/[id]">): Promise<Metadata> {
  await connection();
  const data = await getCourse(Number((await props.params).id));
  return { title: data ? data.course.groupName ?? data.course.name : "Activity" };
}

const WEEKDAY = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const FIELD_LABELS: Record<string, string> = {
  name: "Name", description: "Description", category: "Category", registrationUrl: "Registration link",
  ageMin: "Minimum age", ageMax: "Maximum age", birthYearMin: "Born from", birthYearMax: "Born until",
  gradeMin: "From grade", gradeMax: "Up to grade", venue: "Venue", address: "Address", municipality: "Municipality",
  season: "Season", startDate: "Start date", endDate: "End date", startTime: "Start time", endTime: "End time", weekdays: "Days",
  priceIsk: "Price", priceNotes: "Price notes", label: "Session", registrationOpensAt: "Registration opens", registrationDeadline: "Registration deadline",
  availability: "Availability", capacityRemaining: "Places left", "*": "All fields",
};

function Translated({ value, className = "" }: { value: string | null; className?: string }) {
  const t = en(value);
  if (!t) return null;
  return (
    <span className={className}>
      {t.text}
      {!t.translated && (
        <span className="ml-1.5 inline-flex items-center gap-0.5 align-middle text-[11px] font-medium text-slate-400" title="Published in Icelandic">
          <Languages className="h-3 w-3" aria-hidden /> In Icelandic
        </span>
      )}
    </span>
  );
}

export default async function CoursePage(props: PageProps<"/courses/[id]">) {
  await connection();
  const { id } = await props.params;
  const data = await getCourse(Number(id));
  if (!data) notFound();
  const { course: c, provider: p, source, sessions, evidence, versions } = data;
  const archivedSeason = c.dataStatus === "historical" ? c.season : null;
  const season = archivedSeason ?? config.planningSeason;
  const [kids, statuses, saved] = await Promise.all([getMyChildrenLite(season), getChildStatuses(sessions.map((s) => s.id)), getSavedCourseIds()]);
  const status = courseStatus(sessions, { archivedSeason, cancelled: c.cancelled });
  const unavailable = isUnavailable(status);
  const g = groupOf(c.category);
  const ages = describeEligibility(c);
  // Variants of a grouped activity are shown under the group's name; the page is the chosen variant.
  const title = c.groupName ?? c.name;
  const subtitle = c.groupName ? c.groupNameEn : englishName(c);
  const variants = c.groupKey ? await listGroupVariants(c.groupKey) : [];
  const labels = variantLabels(variants);
  const times = [...new Set(sessions.filter((s) => s.startTime && s.endTime).map((s) => `${s.startTime}–${s.endTime}`))];
  const prices = sessions.map((s) => s.priceIsk).filter((x): x is number => x != null);
  const dated = sessions.filter((s) => s.startDate);
  const now = new Date();

  // Similar activities: same interest group, same season, overlapping ages – bookable ones first.
  const mode = modeFor(season);
  const similar = (await listActivities({ group: g, statuses: catalogueStatuses(mode), season, historicalMode: mode.historical }))
    .filter((r) => r.course.id !== c.id && (!c.groupKey || r.course.groupKey !== c.groupKey))
    .filter((r) => c.ageMin == null || r.course.ageMax == null || r.course.ageMax >= c.ageMin)
    .filter((r) => c.ageMax == null || r.course.ageMin == null || r.course.ageMin <= c.ageMax)
    .sort((a, b) => Number(isUnavailable(a.status)) - Number(isUnavailable(b.status)))
    .slice(0, 4);

  const options: SessionOption[] = sessions.map((s) => ({
    id: s.id,
    label: [en(s.label)?.text, fmt.dateRange(s.startDate, s.endDate)].filter((x, i, a) => x && a.indexOf(x) === i).join(" · "),
    schedulable: !!(s.startDate && s.endDate && s.startTime && s.endTime),
    registrationUrl: s.registrationUrl,
  }));

  return (
    <CourseActionsProvider kids={kids} statuses={statuses} demo={!!archivedSeason}>
      <div className="space-y-10">
        <Link href="/courses" className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-4 w-4" aria-hidden /> All activities
        </Link>

        <div className="grid gap-10 lg:grid-cols-[1fr_360px]">
          <div className="min-w-0 space-y-8">
            <header className="flex gap-4">
              <GroupTile group={g} size="lg" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-500">{categoryName(c.category)}</p>
                <h1 className="text-3xl font-semibold leading-tight tracking-tight text-slate-900">{title}</h1>
                {subtitle && <p className="mt-0.5 text-lg text-slate-500">{subtitle}</p>}
                <p className="mt-2 text-slate-700">{p.name}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <StatusPill status={status} />
                  {c.stale && <span className="text-xs text-amber-700">Information may be out of date</span>}
                  {c.dataStatus === "unverified" && <span className="text-xs text-slate-500">Details not yet confirmed by the provider</span>}
                </div>
              </div>
              <div className="hidden sm:block">
                <SaveButton courseId={c.id} saved={saved.includes(c.id)} variant="button" />
              </div>
            </header>

            {c.imageUrl && c.imageLicense && (
              <figure className="overflow-hidden rounded-3xl">
                {/* eslint-disable-next-line @next/next/no-img-element -- provider-hosted photo with a recorded reuse licence */}
                <img src={c.imageUrl} alt={`Photo from ${p.name}`} className="aspect-[16/7] w-full object-cover" />
                <figcaption className="bg-white px-4 py-2 text-xs text-slate-500">
                  Photo: {c.imageCredit ?? p.name} · {c.imageLicense}
                  {c.imageSourceUrl && <> · <a href={c.imageSourceUrl} target="_blank" rel="noopener noreferrer" className="underline">source</a></>}
                </figcaption>
              </figure>
            )}

            {unavailable && similar.length > 0 && (
              <a href="#similar" className="flex items-center justify-between rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-900 ring-1 ring-rose-200">
                <span>
                  <strong className="font-semibold">{status.label}.</strong> We found {similar.length} similar {similar.length === 1 ? "activity" : "activities"}.
                </span>
                <span className="font-semibold underline">See alternatives</span>
              </a>
            )}

            <dl className="grid grid-cols-2 gap-4 rounded-3xl bg-white p-5 ring-1 ring-slate-200 sm:grid-cols-3">
              <Fact icon={Users} label="Ages">{ages ?? "Not published"}</Fact>
              <Fact icon={CalendarDays} label="Dates">{dated.length ? fmt.dateRange(dated[0].startDate, [...dated].reverse().find((s) => s.endDate)?.endDate ?? null) : "Not published"}</Fact>
              <Fact icon={Clock} label="Hours">{times.length ? times.slice(0, 2).join(", ") + (times.length > 2 ? " …" : "") : "Not published"}</Fact>
              <Fact icon={MapPin} label="Where">{[c.venue, c.municipality].filter(Boolean).join(", ") ? <Translated value={[c.venue, c.municipality].filter(Boolean).join(", ")} /> : "Not published"}</Fact>
              <Fact icon={Wallet} label="Price">{prices.length ? (Math.min(...prices) === Math.max(...prices) ? fmt.isk(prices[0]) : `${fmt.isk(Math.min(...prices))} – ${fmt.isk(Math.max(...prices))}`) : "Not published"}</Fact>
              <Fact icon={CalendarDays} label="Sessions">{sessions.length || "None published"}</Fact>
            </dl>

            {variants.length > 1 && (
              <section aria-labelledby="options-heading">
                <h2 id="options-heading" className="text-xl font-semibold text-slate-900">Choose an option</h2>
                <p className="mt-1 text-sm text-slate-600">This activity runs for different age groups or hours. Pick one to see its weeks and prices.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {variants.map((v, i) => {
                    const active = v.course.id === c.id;
                    return (
                      <Link
                        key={v.course.id}
                        href={`/courses/${v.course.id}`}
                        scroll={false}
                        aria-current={active ? "page" : undefined}
                        className={`rounded-2xl px-4 py-2.5 text-sm ring-1 transition ${active ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-700 ring-slate-200 hover:ring-slate-400"}`}
                      >
                        <span className="block font-semibold">{labels[i]}</span>
                        <span className={`block text-xs ${active ? "text-white/75" : "text-slate-500"}`}>{v.minPrice != null ? `From ${fmt.isk(v.minPrice)}` : "Price not published"}</span>
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}

            {c.details ? (
              <section className="max-w-3xl">
                <h2 className="text-xl font-semibold text-slate-900">About this activity</h2>
                <p className="mt-2 text-lg leading-relaxed text-slate-700">{c.details}</p>
                <p className="mt-1 text-xs text-slate-500">Summarised in English from the provider’s published description.</p>
              </section>
            ) : (
              c.description && (
                <p className="max-w-3xl text-lg leading-relaxed text-slate-700">
                  <Translated value={c.description} />
                </p>
              )
            )}

            <section>
              <h2 className="text-xl font-semibold text-slate-900">Dates & prices</h2>
              {!sessions.length ? (
                <p className="mt-3 text-slate-600">The provider hasn’t published individual sessions yet.</p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100 overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200">
                  {sessions.map((s) => {
                    const st = sessionStatus(s, { archivedSeason, now });
                    const label = en(s.label);
                    const range = fmt.dateRange(s.startDate, s.endDate);
                    return (
                      <li key={s.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                        <div className="min-w-0 space-y-1">
                          <p className="font-semibold text-slate-900">
                            {range}
                            {label && label.text !== range && <span className="font-normal text-slate-500"> · <Translated value={s.label} /></span>}
                          </p>
                          <p className="text-sm text-slate-600">
                            {s.startTime && s.endTime ? `${s.startTime}–${s.endTime}` : "Hours not published"}
                            {s.weekdays?.length ? ` · ${s.weekdays.map((d) => WEEKDAY[d]).join(", ")}` : ""}
                            {" · "}
                            <span className="font-medium text-slate-800">{s.priceIsk == null ? "Price not published" : fmt.isk(s.priceIsk)}</span>
                          </p>
                          {s.priceNotes && <p className="text-xs text-slate-500"><Translated value={s.priceNotes} /></p>}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <StatusPill status={st} />
                            {s.registrationDeadline && !archivedSeason && <span className="text-xs text-slate-500">Deadline {fmt.dateTime(s.registrationDeadline)}</span>}
                          </div>
                        </div>
                        <div className="shrink-0">
                          <SessionButtons session={options.find((o) => o.id === s.id)!} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <details className="group rounded-3xl bg-white ring-1 ring-slate-200">
              <summary className="flex cursor-pointer items-center justify-between p-5">
                <span>
                  <span className="font-semibold text-slate-900">About this information</span>
                  <span className="block text-sm text-slate-500">
                    {archivedSeason ? `Archived from the provider’s website after summer ${archivedSeason}.` : c.lastVerifiedAt ? `Checked with the provider ${fmt.ago(c.lastVerifiedAt, now)}.` : "Not yet checked with the provider."}
                  </span>
                </span>
                <ChevronDown className="h-5 w-5 text-slate-400 transition group-open:rotate-180" aria-hidden />
              </summary>
              <div className="space-y-6 border-t border-slate-100 p-5">
                <div className="flex flex-wrap items-center gap-4">
                  {c.sourceUrl && (
                    <a className="text-sm font-semibold text-fjord-700 underline" href={c.sourceUrl} target="_blank" rel="noopener noreferrer">
                      Provider’s page{source ? ` (${source.name})` : ""} ↗
                    </a>
                  )}
                  {c.dataStatus !== "demo" && <VerifyNowButton courseId={c.id} />}
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Original information (Icelandic, as published)</h3>
                  <p className="mt-1 text-xs text-slate-500">Each detail above comes from this text on the provider’s page.</p>
                  {!evidence.length ? (
                    <p className="mt-2 text-sm text-slate-500">No source text recorded.</p>
                  ) : (
                    <ul className="mt-3 divide-y divide-slate-100 rounded-2xl ring-1 ring-slate-200">
                      {evidence.map((e) => (
                        <li key={e.id} className="grid gap-1 px-4 py-2.5 text-sm sm:grid-cols-[150px_1fr]">
                          <span className="font-medium text-slate-700">{FIELD_LABELS[e.field] ?? e.field}</span>
                          <span lang="is" className="text-slate-700">“{e.snippet}”</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {versions.length > 0 && (
                  <details>
                    <summary className="cursor-pointer text-sm font-semibold text-fjord-700">Change history ({versions.length})</summary>
                    <ul className="mt-2 space-y-1 text-xs text-slate-600">
                      {versions.map((v) => (
                        <li key={v.id}>
                          {fmt.dateTime(v.changedAt)} · {v.reason}
                          {v.before ? ` · ${Object.keys(v.after ?? {}).map((k) => `${FIELD_LABELS[k] ?? k}: ${JSON.stringify(v.before?.[k])} → ${JSON.stringify(v.after?.[k])}`).join("; ")}` : ""}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                <details>
                  <summary className="cursor-pointer text-sm font-semibold text-fjord-700">Report a mistake</summary>
                  <div className="mt-3 max-w-md">
                    <ReportForm courseId={c.id} />
                  </div>
                </details>
              </div>
            </details>
          </div>

          <aside className="lg:sticky lg:top-24 lg:self-start">
            <Card className="p-5 shadow-lg shadow-slate-200/50">
              <div className="mb-4 flex items-baseline justify-between gap-2">
                <p className="text-xl font-semibold text-slate-900">{prices.length ? (prices.length > 1 && Math.min(...prices) !== Math.max(...prices) ? `From ${fmt.isk(Math.min(...prices))}` : fmt.isk(prices[0])) : "Price not published"}</p>
                <div className="sm:hidden">
                  <SaveButton courseId={c.id} saved={saved.includes(c.id)} />
                </div>
              </div>
              <RegisterCard sessions={options} courseUrl={c.registrationUrl} season={season} planHref="/plan" />
            </Card>
          </aside>
        </div>

        {similar.length > 0 && (
          <section id="similar" className="scroll-mt-24">
            <h2 className="text-xl font-semibold text-slate-900">{unavailable ? "Similar activities" : "You might also like"}</h2>
            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {similar.map((r) => <CourseCard key={r.course.id} row={r} {...savedState(r, saved)} />)}
            </div>
          </section>
        )}
      </div>
    </CourseActionsProvider>
  );
}

function Fact({ icon: I, label, children }: { icon: typeof Users; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-2.5">
      <I className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
      <div className="min-w-0">
        <dt className="text-xs text-slate-500">{label}</dt>
        <dd className="text-sm font-medium text-slate-900">{children}</dd>
      </div>
    </div>
  );
}
