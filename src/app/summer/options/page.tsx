import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, Car, Clock, Footprints, Lock, Palette, PiggyBank, Scale, Sparkles, Volleyball, type LucideIcon } from "lucide-react";
import { getOwnChild } from "@/lib/session";
import type { PlanResult, StrategyKey } from "@/lib/optimizer/types";
import { groupOf } from "@/lib/domain/groups";
import { applyPlanAction } from "@/app/actions";
import { buildOptimizerInput } from "@/lib/planner/load";
import { generatePlans } from "@/lib/optimizer/solver";
import { EmptyState, GroupTile, btn } from "@/components/ui";
import * as fmt from "@/lib/format";

export const metadata: Metadata = { title: "Compare plans" };

const ICON: Record<StrategyKey, LucideIcon> = { balanced: Scale, budget: PiggyBank, sports: Volleyball, creative: Palette, max_coverage: Clock, min_travel: Footprints };
const ORDER: StrategyKey[] = ["balanced", "budget", "sports", "creative", "max_coverage", "min_travel"];
const SHORT: Record<StrategyKey, string> = {
  balanced: "A mix of interests, coverage, cost and travel.",
  budget: "The lowest total cost that still covers the summer.",
  sports: "More sports and active days.",
  creative: "More arts, music, drama and making.",
  max_coverage: "Covers as many of your hours as possible.",
  min_travel: "Activities close to home.",
};

export default async function OptionsPage(props: PageProps<"/summer/options">) {
  await connection();
  const sp = await props.searchParams;
  const own = await getOwnChild(Number(sp.child));
  if (!own) notFound();
  const { child } = own;
  // Always compare fresh plans built from the current calendar (confirmed activities and time away
  // are fixed). The optimiser is deterministic, so "Use this plan" rebuilds exactly this plan.
  const input = await buildOptimizerInput(child.id, { keepPlanned: false });
  const all = (input ? generatePlans(input) : [])
    .map((plan) => ({ plan }))
    .sort((a, b) => ORDER.indexOf(a.plan.strategy) - ORDER.indexOf(b.plan.strategy));
  // Strategies that end up with exactly the same activities are shown once.
  const keyOf = (p: PlanResult) => p.items.map((i) => i.key).sort().join();
  const plans: { plan: PlanResult; sameAs: string[] }[] = [];
  for (const x of all) {
    const twin = plans.find((y) => keyOf(y.plan) === keyOf(x.plan));
    if (twin) twin.sameAs.push(x.plan.title);
    else plans.push({ ...x, sameAs: [] });
  }
  const best = plans.length
    ? {
        cov: Math.max(...plans.map((p) => p.plan.totals.coveragePct)),
        cost: Math.min(...plans.map((p) => p.plan.totals.costIsk)),
        travel: Math.min(...plans.map((p) => p.plan.totals.avgTravelMinutes ?? Infinity)),
      }
    : null;

  return (
    <div className="space-y-8">
      <Link href={`/summer?child=${child.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to {child.nickname}’s summer
      </Link>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Compare plans for {child.nickname}</h1>
          <p className="mt-2 flex items-center gap-1.5 text-slate-600">
            <Lock className="h-4 w-4 text-emerald-600" aria-hidden /> Confirmed registrations are kept in every plan.
          </p>
        </div>

      </div>

      {!plans.length ? (
        <EmptyState icon={Sparkles} title="No plans yet">Something went wrong building plans. Try again from the calendar.</EmptyState>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {plans.map(({ plan, sameAs }) => {
            const I = ICON[plan.strategy];
            const chosen = plan.items.filter((i) => i.source === "chosen");
            const tags = [
              plan.totals.coveragePct === best!.cov && "Most coverage",
              plan.totals.costIsk === best!.cost && "Lowest cost",
              plan.totals.avgTravelMinutes != null && plan.totals.avgTravelMinutes === best!.travel && "Least travel",
            ].filter(Boolean) as string[];
            return (
              <article key={plan.strategy} className="flex flex-col rounded-3xl bg-white p-6 ring-1 ring-slate-200">
                <div className="flex items-start gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-fjord-50 text-fjord-700">
                    <I className="h-6 w-6" aria-hidden />
                  </span>
                  <div className="flex-1">
                    <h2 className="text-lg font-semibold text-slate-900">{plan.title}</h2>
                    <p className="text-sm text-slate-600">{SHORT[plan.strategy]}</p>
                    {sameAs.length > 0 && <p className="mt-1 text-xs text-slate-500">Same result as {sameAs.join(" and ")} with your preferences.</p>}
                    {tags.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {tags.map((t) => <span key={t} className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">{t}</span>)}
                      </div>
                    )}
                  </div>
                </div>
                <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Metric label="Hours covered" value={`${Math.round(plan.totals.coveragePct)}%`} />
                  <Metric label="Total cost" value={fmt.isk(plan.totals.costIsk)} hint={plan.totals.costUnknownCount ? `+${plan.totals.costUnknownCount} without price` : undefined} />
                  <Metric label="Match interests" value={plan.totals.interestMatchPct == null ? "—" : `${plan.totals.interestMatchPct}%`} />
                  <Metric label="Avg. travel" value={plan.totals.avgTravelMinutes == null ? "—" : `${plan.totals.avgTravelMinutes} min`} icon={Car} />
                </dl>
                <details className="group mt-5">
                  <summary className="cursor-pointer text-sm font-semibold text-fjord-700">
                    {chosen.length} new {chosen.length === 1 ? "activity" : "activities"}
                    {plan.gaps.length ? ` · ${plan.gaps.length} open ${plan.gaps.length === 1 ? "period" : "periods"}` : " · no open weeks"}
                  </summary>
                  <ul className="mt-3 space-y-2">
                    {plan.items.map((i) => (
                      <li key={i.key} className="flex items-center gap-3 text-sm">
                        <GroupTile group={groupOf(i.category)} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-slate-900">
                            {i.locked && <Lock className="mr-1 inline h-3 w-3 text-emerald-600" aria-label="Confirmed" />}
                            {i.courseId ? <Link href={`/courses/${i.courseId}`} className="hover:underline">{i.title}</Link> : i.title}
                          </span>
                          <span className="text-xs text-slate-500">{fmt.dateRange(i.startDate, i.endDate)} · {i.startTime}–{i.endTime}</span>
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-slate-600">{fmt.isk(i.priceIsk)}</span>
                      </li>
                    ))}
                    {plan.gaps.map((g) => (
                      <li key={g.startDate} className="rounded-xl border border-dashed border-rose-300 bg-rose-50/40 px-3 py-2 text-xs text-rose-900">
                        Open {fmt.dateRange(g.startDate, g.endDate)} – {gapReason(g.reason)}
                      </li>
                    ))}
                  </ul>
                </details>
                <form action={applyPlanAction} className="mt-auto pt-6">
                  <input type="hidden" name="childId" value={child.id} />
                  <input type="hidden" name="strategy" value={plan.strategy} />
                  <button className={`${plan.strategy === "balanced" ? btn.primary : btn.secondary} w-full`} disabled={!chosen.length && !plan.items.length}>
                    Use this plan
                  </button>
                </form>
              </article>
            );
          })}
        </div>
      )}
      {plans.length > 0 && <p className="text-center text-xs text-slate-500">Using a plan replaces the current suggestions. Confirmed activities and trips are never changed.</p>}
    </div>
  );
}

function Metric({ label, value, hint, icon: I }: { label: string; value: string; hint?: string; icon?: LucideIcon }) {
  return (
    <div className="rounded-2xl bg-slate-50 px-3 py-2.5">
      <dt className="flex items-center gap-1 text-[11px] font-medium text-slate-500">{I && <I className="h-3 w-3" aria-hidden />}{label}</dt>
      <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">{value}</dd>
      {hint && <dd className="text-[11px] text-slate-500">{hint}</dd>}
    </div>
  );
}

/** Plain-language version of the optimiser's gap reasons. */
function gapReason(r: string): string {
  if (r.startsWith("Budget")) return "the budget is used up";
  if (r.startsWith("Remaining eligible")) return "the remaining options clash with other plans or are too far away";
  if (r.startsWith("Only waitlisted")) return "only waitlisted options";
  if (r.startsWith("No eligible")) return "nothing suitable for this age";
  return "no activities listed for these dates";
}
