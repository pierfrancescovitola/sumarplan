import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { ArrowLeft, Check, Mail, Smartphone } from "lucide-react";
import { getHousehold } from "@/lib/session";
import { ALERT_TYPES, alertEnabled } from "@/lib/notifications";
import { updateAlertPrefs } from "@/app/actions";
import { btn } from "@/components/ui";

export const metadata: Metadata = { title: "Alert settings" };

export default async function AlertSettingsPage(props: PageProps<"/notifications/settings">) {
  await connection();
  const sp = await props.searchParams;
  const hh = await getHousehold();
  const prefs = hh?.alertPrefs ?? null;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/notifications" className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Alerts
      </Link>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Alert settings</h1>
        <p className="mt-2 text-slate-600">For activities you’ve saved or added to a child’s summer.</p>
      </div>
      <form action={updateAlertPrefs} className="overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200">
        <div className="grid grid-cols-[1fr_72px_72px] items-center gap-2 border-b border-slate-100 bg-slate-50 px-5 py-3 text-xs font-medium text-slate-500">
          <span>Tell me when…</span>
          <span className="flex flex-col items-center gap-0.5"><Smartphone className="h-4 w-4" aria-hidden />In app</span>
          <span className="flex flex-col items-center gap-0.5"><Mail className="h-4 w-4" aria-hidden />Email</span>
        </div>
        <ul className="divide-y divide-slate-100">
          {ALERT_TYPES.map((a) => {
            const soon = a.status === "soon";
            return (
              <li key={a.key} className="grid grid-cols-[1fr_72px_72px] items-center gap-2 px-5 py-4">
                <div>
                  <p className="font-medium text-slate-900">
                    {a.label}
                    {soon && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">Coming soon</span>}
                  </p>
                  <p className="text-sm text-slate-500">{a.description}</p>
                  {a.status === "limited" && <p className="mt-0.5 text-xs text-amber-700">Only for the few providers that publish availability online.</p>}
                </div>
                <label className="flex justify-center">
                  <input
                    type="checkbox"
                    name={a.key}
                    defaultChecked={!soon && alertEnabled(prefs, a.key)}
                    disabled={soon}
                    className="peer sr-only"
                    aria-label={`${a.label}, in app`}
                  />
                  <span className="relative h-6 w-11 rounded-full bg-slate-300 transition peer-checked:bg-fjord-600 peer-disabled:opacity-40 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
                </label>
                <span className="flex justify-center" title="Email alerts are coming soon">
                  <span className="relative h-6 w-11 rounded-full bg-slate-200 opacity-50 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow" aria-label="Email – coming soon" />
                </span>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 px-5 py-4">
          <p className="text-xs text-slate-500">Email alerts are coming soon. For now, alerts appear under the bell.</p>
          <div className="flex items-center gap-3">
            {sp.saved === "1" && <span className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700"><Check className="h-4 w-4" aria-hidden /> Saved</span>}
            <button className={btn.primary}>Save</button>
          </div>
        </div>
      </form>
    </div>
  );
}
