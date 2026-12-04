"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Compass, Heart, Home } from "lucide-react";

const LINKS = [
  { href: "/courses", label: "Explore", icon: Compass, match: /^\/courses/ },
  { href: "/summer", label: "My summer", icon: CalendarDays, match: /^\/(summer|plan|children)/ },
  { href: "/saved", label: "Saved", icon: Heart, match: /^\/saved/ },
];

export function DesktopNav() {
  const path = usePathname();
  return (
    <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
      {LINKS.map((l) => {
        const active = l.match.test(path);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-full px-4 py-2 text-sm font-medium transition ${active ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"}`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Bottom tab bar on phones. */
export function MobileTabBar() {
  const path = usePathname();
  const tabs = [{ href: "/", label: "Home", icon: Home, match: /^\/$/ }, ...LINKS];
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <div className="grid grid-cols-4">
        {tabs.map((t) => {
          const active = t.match.test(path);
          const I = t.icon;
          return (
            <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${active ? "text-fjord-700" : "text-slate-500"}`}>
              <I className="h-5 w-5" aria-hidden strokeWidth={active ? 2.4 : 1.8} />
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
