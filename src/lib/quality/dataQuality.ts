/**
 * Course data quality and monitoring review. Read-only: it reports what is missing, inconsistent
 * or unschedulable, and whether the monitoring jobs are set up to refresh data at least daily.
 * Nothing is inferred or fixed here.
 */
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { config } from "@/lib/config";
import { describeEligibility } from "@/lib/domain/eligibility";
import { toMinutes } from "@/lib/domain/dates";

export type Issue = { courseId: number; course: string; provider: string; season: number | null; issue: string };

export type QualityReport = {
  generatedAt: string;
  courses: number;
  sessions: number;
  schedulableSessions: number;
  coverage: { label: string; have: number; of: number }[];
  issues: { kind: string; items: Issue[] }[];
  duplicatesHidden: number;
  openReviews: Record<string, number>;
  jobs: { key: string; cron: string; enabled: boolean; lastRun: string | null; lastStatus: string | null; dailyOrMore: boolean }[];
  sources: { name: string; adapter: string; enabled: boolean; status: string; lastSuccess: string | null; lastError: string | null }[];
  candidates: { title: string; url: string | null; via: string }[];
};

/** Crude cron check: does the expression run at least once every day? */
function runsDaily(cron: string): boolean {
  const [min, hour, dom, mon, dow] = cron.trim().split(/\s+/);
  return !!min && !!hour && dom === "*" && mon === "*" && dow === "*";
}

export async function buildQualityReport(): Promise<QualityReport> {
  const db = await getDb();
  const rows = await db
    .select({ c: schema.courses, p: schema.providers })
    .from(schema.courses)
    .innerJoin(schema.providers, eq(schema.providers.id, schema.courses.providerId))
    .where(isNull(schema.courses.duplicateOf));
  const sessions = await db.select().from(schema.sessions);
  const issues = new Map<string, Issue[]>();
  const add = (kind: string, c: (typeof rows)[number], issue: string) =>
    issues.set(kind, [...(issues.get(kind) ?? []), { courseId: c.c.id, course: c.c.name, provider: c.p.name, season: c.c.season, issue }]);

  let withPrice = 0, withDates = 0, withHours = 0, withLink = 0, withAges = 0, schedulable = 0, withAvail = 0, withRegDates = 0;
  let total = 0;
  for (const r of rows) {
    const c = r.c;
    const ss = sessions.filter((s) => s.courseId === c.id);
    total += ss.length;
    if (!describeEligibility(c)) add("Age eligibility not published", r, c.eligibilityText ? `Published text could not be interpreted: “${c.eligibilityText}”` : "No age, birth-year or grade rule on the source page");
    if (c.eligibilityText && /\b\d{3}\b/.test(c.eligibilityText)) add("Possible typo on the provider’s page", r, `Eligibility text “${c.eligibilityText}” contains a three-digit year`);
    if (c.ageMin != null && c.ageMax != null && c.ageMin > c.ageMax) add("Inconsistent information", r, `Minimum age ${c.ageMin} is above maximum age ${c.ageMax}`);
    if (!c.registrationUrl && !ss.some((s) => s.registrationUrl)) add("Missing registration link", r, "Neither the course nor any session has a registration link");
    if (!ss.length) add("No sessions published", r, "The source lists the course but no dates");
    if (describeEligibility(c)) withAges++;
    for (const s of ss) {
      const label = s.label ?? s.startDate ?? `session ${s.id}`;
      if (s.priceIsk != null) withPrice++;
      else add("Missing price", r, `${label}: price not published`);
      if (s.startDate && s.endDate) withDates++;
      if (s.startTime && s.endTime) withHours++;
      if (s.registrationUrl || c.registrationUrl) withLink++;
      if (s.availability !== "unknown") withAvail++;
      if (s.registrationOpensAt || s.registrationDeadline) withRegDates++;
      const ok = !!(s.startDate && s.endDate && s.startTime && s.endTime);
      if (ok) schedulable++;
      else add("Cannot be scheduled", r, `${label}: ${!s.startDate || !s.endDate ? "dates" : "daily hours"} not published`);
      if (s.startDate && s.endDate && s.endDate < s.startDate) add("Inconsistent information", r, `${label}: ends before it starts`);
      if (s.startTime && s.endTime && toMinutes(s.endTime) <= toMinutes(s.startTime)) add("Inconsistent information", r, `${label}: end time ${s.endTime} is not after ${s.startTime}`);
      if (c.season && s.startDate && Number(s.startDate.slice(0, 4)) !== c.season) add("Inconsistent information", r, `${label}: dated ${s.startDate} but listed for summer ${c.season}`);
      if (s.priceIsk != null && s.priceIsk > 0 && s.priceIsk < 1000) add("Inconsistent information", r, `${label}: unusually low price ${s.priceIsk} kr. – check the source`);
    }
  }

  const dupeCount = (await db.select({ id: schema.courses.id }).from(schema.courses).where(isNotNull(schema.courses.duplicateOf))).length;
  const reviews = await db.select({ kind: schema.reviewItems.kind }).from(schema.reviewItems).where(isNull(schema.reviewItems.resolvedAt));
  const openReviews: Record<string, number> = {};
  for (const r of reviews) openReviews[r.kind] = (openReviews[r.kind] ?? 0) + 1;

  const schedules = await db.select().from(schema.jobSchedules);
  const jobs = [];
  for (const j of schedules) {
    const [last] = await db.select().from(schema.jobRuns).where(eq(schema.jobRuns.jobKey, j.key)).orderBy(desc(schema.jobRuns.startedAt)).limit(1);
    jobs.push({ key: j.key, cron: j.cron, enabled: j.enabled, lastRun: last?.startedAt.toISOString() ?? null, lastStatus: last?.status ?? null, dailyOrMore: runsDaily(j.cron) });
  }
  const srcs = (await db.select().from(schema.sources)).map((s) => ({
    name: s.name,
    adapter: s.adapter,
    enabled: s.enabled,
    status: s.status,
    lastSuccess: s.lastSuccessAt?.toISOString() ?? null,
    lastError: s.lastError,
  }));
  const discovered = await db
    .select()
    .from(schema.reviewItems)
    .where(and(eq(schema.reviewItems.kind, "discovered_source"), isNull(schema.reviewItems.resolvedAt)));
  const notIntegrated = srcs.filter((s) => (s.status === "not_integrated" || !s.enabled) && !/fictional/i.test(s.name));

  return {
    generatedAt: new Date().toISOString(),
    courses: rows.length,
    sessions: total,
    schedulableSessions: schedulable,
    coverage: [
      { label: "Sessions with dates", have: withDates, of: total },
      { label: "Sessions with daily hours", have: withHours, of: total },
      { label: "Sessions with a price", have: withPrice, of: total },
      { label: "Sessions with a registration link", have: withLink, of: total },
      { label: "Sessions with published availability", have: withAvail, of: total },
      { label: "Sessions with registration opening/deadline dates", have: withRegDates, of: total },
      { label: "Courses with an age rule", have: withAges, of: rows.length },
    ],
    issues: [...issues].map(([kind, items]) => ({ kind, items })).sort((a, b) => b.items.length - a.items.length),
    duplicatesHidden: dupeCount,
    openReviews,
    jobs,
    sources: srcs,
    candidates: [
      ...discovered.map((d) => ({ title: d.title, url: (d.details as { url?: string } | null)?.url ?? null, via: "Discovered, awaiting review" })),
      ...notIntegrated.map((s) => ({ title: s.name, url: null, via: `Source registry: ${s.status}${s.enabled ? "" : ", disabled"}` })),
    ],
  };
}

export function reportToMarkdown(r: QualityReport): string {
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
  const lines = [
    `# Course data quality – ${r.generatedAt.slice(0, 10)}`,
    "",
    `${r.courses} courses (duplicates excluded), ${r.sessions} sessions, ${r.schedulableSessions} schedulable (${pct(r.schedulableSessions, r.sessions)}). Upcoming season: ${config.planningSeason}.`,
    "",
    "## Completeness",
    "",
    "| Field | Have | Of | Share |",
    "|---|---|---|---|",
    ...r.coverage.map((c) => `| ${c.label} | ${c.have} | ${c.of} | ${pct(c.have, c.of)} |`),
    "",
    "## Issues",
    "",
    ...r.issues.flatMap((g) => [`### ${g.kind} (${g.items.length})`, "", ...g.items.map((i) => `- **${i.course}** (${i.provider}${i.season ? `, ${i.season}` : ""}): ${i.issue}`), ""]),
    `Duplicates already merged and hidden from parents: ${r.duplicatesHidden}. Open review items: ${Object.entries(r.openReviews).map(([k, n]) => `${k} ${n}`).join(", ") || "none"}.`,
    "",
    "## Monitoring schedule",
    "",
    "| Job | Schedule (cron, Iceland time) | Enabled | Runs at least daily | Last run | Last status |",
    "|---|---|---|---|---|---|",
    ...r.jobs.map((j) => `| ${j.key} | \`${j.cron}\` | ${j.enabled ? "yes" : "no"} | ${j.dailyOrMore ? "yes" : "no"} | ${j.lastRun?.slice(0, 16).replace("T", " ") ?? "never"} | ${j.lastStatus ?? "—"} |`),
    "",
    "## Sources",
    "",
    "| Source | Adapter | Enabled | Status | Last success | Last error |",
    "|---|---|---|---|---|---|",
    ...r.sources.map((s) => `| ${s.name} | ${s.adapter} | ${s.enabled ? "yes" : "no"} | ${s.status} | ${s.lastSuccess?.slice(0, 10) ?? "never"} | ${(s.lastError ?? "").slice(0, 80)} |`),
    "",
    "## Providers that could be added",
    "",
    ...(r.candidates.length ? r.candidates.map((c) => `- ${c.title}${c.url ? ` – ${c.url}` : ""} (${c.via})`) : ["- none recorded"]),
    "",
  ];
  return lines.join("\n");
}
