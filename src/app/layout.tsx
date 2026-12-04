import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { NotificationBell } from "@/components/NotificationBell";
import { SeasonSwitch } from "@/components/SeasonBar";
import { DesktopNav, MobileTabBar } from "@/components/nav/NavLinks";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Sumarplan – your children's summer, sorted", template: "%s · Sumarplan" },
  description: "Find summer activities for children in Iceland, build a plan around work and holidays, and keep every registration in one calendar.",
};

export const viewport: Viewport = { themeColor: "#fbfaf7" };

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2" aria-label="Sumarplan home">
      <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden>
        <rect width="32" height="32" rx="10" className="fill-fjord-700" />
        <circle cx="21.5" cy="11" r="4.5" className="fill-sand-300" />
        <path d="M4 25 L12 15 L17 21 L21 17 L28 25 Z" className="fill-fjord-200" />
      </svg>
      <span className="text-lg font-semibold tracking-tight text-slate-900">Sumarplan</span>
    </Link>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-[#fbfaf7]/90 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
            <div className="flex items-center gap-8">
              <Logo />
              <Suspense fallback={<span className="hidden md:block md:w-72" />}>
                <DesktopNav />
              </Suspense>
            </div>
            <div className="flex items-center gap-2">
              <Suspense fallback={<span className="h-8 w-24 rounded-full bg-slate-100" />}>
                <SeasonSwitch />
              </Suspense>
              <Suspense fallback={<span className="w-9" />}>
                <NotificationBell />
              </Suspense>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-28 pt-6 sm:px-6 sm:pt-10 md:pb-16">{children}</main>
        <footer className="hidden border-t border-slate-200 md:block">
          <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-8 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <p>Registration and payment always happen on each provider’s own website.</p>
            <nav className="flex flex-wrap gap-x-6 gap-y-2" aria-label="Footer">
              <Link className="hover:text-slate-900" href="/about">About</Link>
              <Link className="hover:text-slate-900" href="/friends">Friends &amp; Groups</Link>
              <Link className="hover:text-slate-900" href="/notifications/settings">Alert settings</Link>
              <Link className="hover:text-slate-900" href="/admin">For administrators</Link>
            </nav>
          </div>
        </footer>
        <Suspense fallback={null}>
          <MobileTabBar />
        </Suspense>
      </body>
    </html>
  );
}
