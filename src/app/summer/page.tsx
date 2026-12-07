import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Archive, CalendarDays } from "lucide-react";
import { getHousehold } from "@/lib/session";
import { getSeasonMode } from "@/lib/season";
import { loadFamilyCalendar } from "@/lib/planner/family";
import { EmptyState, btn } from "@/components/ui";
import { FamilyCalendar } from "@/components/summer/FamilyCalendar";
import { AssistantPanel } from "@/components/assistant/AssistantPanel";
import { assistantAvailable } from "@/lib/ai/openai";

export const metadata: Metadata = { title: "My summer" };

export default async function SummerPage(props: PageProps<"/summer">) {
  await connection();
  const sp = await props.searchParams;
  const mode = await getSeasonMode();
  const hh = await getHousehold();
  const fam = hh ? await loadFamilyCalendar(hh.id, mode.season) : null;

  if (!fam?.children.length) {
    return (
      <div className="mx-auto max-w-2xl pt-6">
        <EmptyState icon={CalendarDays} title={`Plan summer ${mode.season}`} action={<Link href="/plan" className={`${btn.primary} px-6 py-3 text-base`}>Get started</Link>}>
          Tell us about your children and the weeks you need covered. It takes about a minute.
        </EmptyState>
      </div>
    );
  }

  const childParam = Number(sp.child);
  // Vista per singolo figlio di default; "Everyone" solo se richiesta esplicitamente.
  const selected = fam.children.some((c) => c.id === childParam) ? childParam : sp.child === "all" && fam.children.length > 1 ? ("all" as const) : fam.children[0].id;
  const kid = selected === "all" ? null : fam.children.find((c) => c.id === selected)!;
  const title = kid ? `${kid.nickname}’s summer` : "Your family’s summer";
  const notice =
    sp.welcome === "1"
      ? "Your plan is ready. Suggestions have a dashed outline – register with the provider, then lock them in."
      : typeof sp.applied === "string"
        ? `Plan applied: ${sp.applied} suggestion${sp.applied === "1" ? "" : "s"}. Confirmed registrations were kept.`
        : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-sm font-medium text-slate-500">
          {mode.historical ? (
            <span className="inline-flex items-center gap-1.5 text-amber-800">
              <Archive className="h-4 w-4" aria-hidden /> Summer {mode.season} demo · registrations are simulated
            </span>
          ) : (
            `Summer ${mode.season}`
          )}
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-900 sm:text-[2rem]">{title}</h1>
      </div>
      {kid && <AssistantPanel key={kid.id} childId={kid.id} nickname={kid.nickname} configured={assistantAvailable()} demo={mode.historical} />}
      </div>
      <FamilyCalendar key={String(selected)} fam={fam} selected={selected} demo={mode.historical} notice={notice} />
    </div>
  );
}
