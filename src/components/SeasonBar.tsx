import { connection } from "next/server";
import { Archive, Check, ChevronDown, Sun } from "lucide-react";
import { getSeasonMode, allowedSeasons } from "@/lib/season";
import { setSeason } from "@/app/actions";

/**
 * Compact season switch in the header. The historical demonstration is always visibly marked
 * (amber "demo" pill) without a banner on every page.
 */
export async function SeasonSwitch() {
  await connection();
  const mode = await getSeasonMode();
  const [demo, upcoming] = allowedSeasons();
  const options = [
    { season: upcoming, title: `Summer ${upcoming}`, body: "Upcoming summer · only confirmed information", icon: Sun },
    { season: demo, title: `Summer ${demo} demo`, body: "Try everything with last summer's real activities. Nothing can be booked.", icon: Archive },
  ];
  return (
    <details className="group relative">
      <summary
        className={`flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset transition ${
          mode.historical ? "bg-amber-100 text-amber-900 ring-amber-300 hover:bg-amber-200" : "bg-white text-slate-700 ring-slate-300 hover:bg-slate-50"
        }`}
        aria-label="Choose summer"
      >
        {mode.historical ? <Archive className="h-3.5 w-3.5" aria-hidden /> : <Sun className="h-3.5 w-3.5" aria-hidden />}
        {mode.historical ? `${mode.season} demo` : `Summer ${mode.season}`}
        <ChevronDown className="h-3.5 w-3.5 transition group-open:rotate-180" aria-hidden />
      </summary>
      <form action={setSeason} className="absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
        {options.map((o) => {
          const I = o.icon;
          const on = mode.season === o.season;
          return (
            <button key={o.season} name="season" value={o.season} className={`flex w-full items-start gap-3 rounded-xl p-3 text-left hover:bg-slate-50 ${on ? "bg-slate-50" : ""}`}>
              <I className={`mt-0.5 h-4 w-4 shrink-0 ${o.season === demo ? "text-amber-600" : "text-fjord-600"}`} aria-hidden />
              <span className="flex-1">
                <span className="block text-sm font-semibold text-slate-900">{o.title}</span>
                <span className="block text-xs text-slate-500">{o.body}</span>
              </span>
              {on && <Check className="h-4 w-4 text-fjord-700" aria-label="Selected" />}
            </button>
          );
        })}
      </form>
    </details>
  );
}
