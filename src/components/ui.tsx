import type { ReactNode } from "react";
import { Archive, Ban, CircleCheck, CircleHelp, Clock, Palette, Music, Trees, FlaskConical, Tent, Volleyball, XCircle, type LucideIcon } from "lucide-react";
import { AVAILABILITY, DATA_STATUS, PERSONAL_STATUS, type Availability, type DataStatus, type PersonalStatus } from "@/lib/domain/status";
import { GROUPS, type GroupKey } from "@/lib/domain/groups";
import type { RegistrationState, RegistrationStatus } from "@/lib/domain/registration";

// ------------------------------------------------------------------ tokens

export const btn = {
  primary:
    "inline-flex items-center justify-center gap-2 rounded-full bg-fjord-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-fjord-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fjord-600 disabled:opacity-50",
  secondary:
    "inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 ring-1 ring-inset ring-slate-300 transition hover:bg-slate-50 hover:ring-slate-400 disabled:opacity-50",
  accent:
    "inline-flex items-center justify-center gap-2 rounded-full bg-sand-400 px-6 py-3 text-sm font-semibold text-slate-950 shadow-sm transition hover:bg-sand-300 disabled:opacity-50",
  ghost: "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-fjord-700 transition hover:bg-fjord-50 disabled:opacity-50",
  danger: "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-rose-700 transition hover:bg-rose-50 disabled:opacity-50",
  small: "inline-flex items-center justify-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 ring-1 ring-inset ring-slate-300 transition hover:bg-slate-50 disabled:opacity-50",
};

export const input =
  "block w-full rounded-xl border-0 bg-white px-3.5 py-2.5 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:ring-fjord-600";

export const label = "block text-sm font-medium text-slate-700";

// ------------------------------------------------------------------ layout primitives

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-slate-200/80 bg-white ${className}`}>{children}</div>;
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: ReactNode; title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <p className="text-sm font-medium text-slate-500">{eyebrow}</p>}
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-900 sm:text-[2rem]">{title}</h1>
        {description && <div className="mt-2 max-w-2xl text-slate-600">{description}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ title, children, icon: Icon, action }: { title: string; children?: ReactNode; icon?: LucideIcon; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-3xl border border-dashed border-slate-300 bg-white/70 px-6 py-12 text-center">
      {Icon && (
        <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-fjord-50 text-fjord-700">
          <Icon className="h-6 w-6" aria-hidden />
        </span>
      )}
      <p className="text-lg font-semibold text-slate-900">{title}</p>
      {children && <div className="mt-2 max-w-md text-sm text-slate-600">{children}</div>}
      {action && <div className="mt-6 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

// ------------------------------------------------------------------ interest groups

export const GROUP_ICON: Record<GroupKey, LucideIcon> = {
  sports: Volleyball,
  arts: Palette,
  music: Music,
  nature: Trees,
  tech: FlaskConical,
  camps: Tent,
};

export function GroupIcon({ group, className = "h-5 w-5" }: { group: GroupKey; className?: string }) {
  const I = GROUP_ICON[group];
  return <I className={className} aria-hidden />;
}

export function GroupTile({ group, size = "md" }: { group: GroupKey; size?: "sm" | "md" | "lg" }) {
  const cls = size === "lg" ? "h-14 w-14 rounded-2xl" : size === "sm" ? "h-8 w-8 rounded-lg" : "h-11 w-11 rounded-xl";
  const icon = size === "lg" ? "h-7 w-7" : size === "sm" ? "h-4 w-4" : "h-5 w-5";
  return (
    <span className={`flex shrink-0 items-center justify-center ${cls} ${GROUPS[group].tint}`}>
      <GroupIcon group={group} className={icon} />
    </span>
  );
}

// ------------------------------------------------------------------ registration status

const STATE_STYLE: Record<RegistrationState, { cls: string; icon: LucideIcon }> = {
  open: { cls: "bg-emerald-50 text-emerald-800 ring-emerald-600/20", icon: CircleCheck },
  soon: { cls: "bg-sky-50 text-sky-800 ring-sky-600/20", icon: Clock },
  sold_out: { cls: "bg-rose-50 text-rose-800 ring-rose-600/20", icon: XCircle },
  closed: { cls: "bg-slate-100 text-slate-700 ring-slate-500/20", icon: Ban },
  cancelled: { cls: "bg-rose-50 text-rose-800 ring-rose-600/20", icon: Ban },
  unknown: { cls: "bg-white text-slate-600 ring-slate-300", icon: CircleHelp },
  archived: { cls: "bg-amber-50 text-amber-900 ring-amber-500/25", icon: Archive },
};

export function StatusPill({ status, className = "" }: { status: RegistrationStatus; className?: string }) {
  const s = STATE_STYLE[status.state];
  const I = s.icon;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${s.cls} ${className}`}>
      <I className="h-3.5 w-3.5" aria-hidden />
      {status.label}
    </span>
  );
}

// ------------------------------------------------------------------ generic badges (also used by the admin area)

const TONES = {
  emerald: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/25",
  sky: "bg-sky-50 text-sky-800 ring-sky-600/20",
  orange: "bg-orange-50 text-orange-800 ring-orange-600/25",
  rose: "bg-rose-50 text-rose-800 ring-rose-600/20",
  slate: "bg-slate-100 text-slate-700 ring-slate-500/20",
  zinc: "bg-zinc-100 text-zinc-700 ring-zinc-500/20",
  violet: "bg-violet-50 text-violet-800 ring-violet-600/25",
  indigo: "bg-indigo-50 text-indigo-800 ring-indigo-600/20",
  fjord: "bg-fjord-50 text-fjord-800 ring-fjord-600/20",
} as const;
export type Tone = keyof typeof TONES;

export function Badge({ tone = "zinc", children, title, icon }: { tone?: Tone; children: ReactNode; title?: string; icon?: ReactNode }) {
  return (
    <span title={title} className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TONES[tone]}`}>
      {icon}
      {children}
    </span>
  );
}

export function DataStatusBadge({ status, stale }: { status: DataStatus; stale?: boolean }) {
  const d = DATA_STATUS[status];
  return (
    <span className="inline-flex gap-1">
      <Badge tone={d.tone} title={d.description}>
        {d.label}
      </Badge>
      {stale && status !== "demo" && (
        <Badge tone="amber" title="The source could not be re-checked recently. Showing the last known information.">
          Possibly outdated
        </Badge>
      )}
    </span>
  );
}

export function AvailabilityBadge({ status, capacity }: { status: Availability; capacity?: number | null }) {
  const a = AVAILABILITY[status];
  return (
    <Badge tone={a.tone}>
      {a.label}
      {status === "limited" && capacity != null ? ` · ${capacity} left` : ""}
    </Badge>
  );
}

export function PersonalStatusBadge({ status, locked }: { status: PersonalStatus; locked?: boolean }) {
  const p = PERSONAL_STATUS[status];
  return (
    <Badge tone={p.tone}>
      {locked ? "🔒 " : ""}
      {p.label}
    </Badge>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "good" | "warn" | "bad" }) {
  const color = tone === "bad" ? "text-rose-700" : tone === "warn" ? "text-amber-700" : tone === "good" ? "text-emerald-700" : "text-slate-900";
  return (
    <Card className="p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${color}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </Card>
  );
}

export function Notice({ tone = "info", title, children }: { tone?: "info" | "warn" | "demo" | "error"; title?: string; children: ReactNode }) {
  const cls = {
    info: "border-sky-200 bg-sky-50 text-sky-900",
    warn: "border-amber-200 bg-amber-50 text-amber-900",
    demo: "border-violet-200 bg-violet-50 text-violet-900",
    error: "border-rose-200 bg-rose-50 text-rose-900",
  }[tone];
  return (
    <div className={`rounded-xl border px-4 py-3 text-sm ${cls}`}>
      {title && <p className="font-semibold">{title}</p>}
      <div className={title ? "mt-0.5" : ""}>{children}</div>
    </div>
  );
}
