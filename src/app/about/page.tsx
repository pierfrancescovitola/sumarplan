import Link from "next/link";
import type { Metadata } from "next";
import { CalendarCheck, Lock, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { btn } from "@/components/ui";
import { CATEGORY_IMAGES } from "@/lib/domain/categoryImages";
import { categoryLabel } from "@/lib/domain/taxonomy";

export const metadata: Metadata = { title: "About" };

export default function AboutPage() {
  const points = [
    { icon: Search, title: "Activities from across Iceland", body: "Sports clubs, museums, libraries, municipalities and more – with original names, prices in krónur and the provider’s own registration page." },
    { icon: RefreshCw, title: "Checked against the source", body: "Details are taken from providers’ own websites, and every fact keeps the text it came from. If something isn’t published, we say so instead of guessing." },
    { icon: CalendarCheck, title: "You register with the provider", body: "Sumarplan doesn’t take payments or sign children up. You register on the provider’s site, then mark it as registered to lock it in your calendar." },
    { icon: ShieldCheck, title: "Minimal personal data", body: "Just a first name or nickname, a birth year and a general area. No kennitala, addresses or accounts." },
  ];
  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <div>
        <h1 className="text-4xl font-semibold tracking-tight text-slate-900">About Sumarplan</h1>
        <p className="mt-3 text-lg text-slate-600">Planning children’s summers in Iceland means dozens of websites, registration dates and spreadsheets. Sumarplan puts it in one place.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {points.map((p) => (
          <div key={p.title} className="rounded-3xl bg-white p-6 ring-1 ring-slate-200">
            <p.icon className="h-6 w-6 text-fjord-700" aria-hidden />
            <p className="mt-3 font-semibold text-slate-900">{p.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{p.body}</p>
          </div>
        ))}
      </div>
      <div className="flex items-start gap-3 rounded-3xl bg-amber-50 p-6 ring-1 ring-amber-200">
        <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden />
        <p className="text-sm text-amber-950">
          <strong>Summer 2026 demo.</strong> Until providers publish their 2027 programmes, you can try every feature with real activities from summer 2026. Those activities are archived and can’t be booked; registrations in the demo are simulated.
        </p>
      </div>
      <Link href="/plan" className={btn.primary}>Plan your summer</Link>
      <section id="photo-credits" className="border-t border-slate-200 pt-8 text-sm text-slate-600">
        <h2 className="font-semibold text-slate-900">Photo credits</h2>
        <p className="mt-1">
          Photos marked “Photo: …” come from the provider’s own website and are credited to it. Photos marked “Illustrative photo” are generic pictures of the activity from Wikimedia Commons – they were not taken at the listed activity.
        </p>
        <ul className="mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-2">
          {Object.entries(CATEGORY_IMAGES).map(([cat, img]) => (
            <li key={cat}>
              <a href={img.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline decoration-slate-300 hover:text-slate-900">{categoryLabel(cat)}</a>
              {" – "}{img.credit === "Unknown" ? "author unknown" : img.credit}, {img.license}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
