import type { Metadata } from "next";
import { EyeOff, Lock, Share2, UserPlus, Users } from "lucide-react";

export const metadata: Metadata = { title: "Friends & Groups" };

/**
 * Design preview of the planned social feature (SOC-1). Nothing here is functional yet and no data
 * is collected. The data model (friend_groups, group_members, plan_shares) is reserved in the schema.
 */
export default function FriendsPage() {
  const steps = [
    { icon: Users, title: "Create a private group", body: "For a class, a team or a few families you know." },
    { icon: UserPlus, title: "Invite other parents", body: "With a private link. Nobody can find the group otherwise." },
    { icon: Share2, title: "Share what you choose", body: "Pick individual activities to share – never the whole calendar." },
  ];
  return (
    <div className="mx-auto max-w-4xl space-y-12">
      <div className="text-center">
        <span className="inline-flex items-center rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-800">Coming soon</span>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-slate-900">Friends &amp; Groups</h1>
        <p className="mx-auto mt-3 max-w-xl text-lg text-slate-600">See which activities your children’s friends are going to, and sign up together.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {steps.map((s) => (
          <div key={s.title} className="rounded-3xl bg-white p-6 ring-1 ring-slate-200">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-50 text-violet-700">
              <s.icon className="h-5 w-5" aria-hidden />
            </span>
            <p className="mt-4 font-semibold text-slate-900">{s.title}</p>
            <p className="mt-1 text-sm text-slate-600">{s.body}</p>
          </div>
        ))}
      </div>

      <div aria-hidden className="mx-auto max-w-md select-none rounded-3xl bg-white p-5 opacity-90 shadow-xl shadow-slate-200 ring-1 ring-slate-200">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Preview</p>
        <p className="mt-2 font-semibold text-slate-900">3rd grade – Melaskóli</p>
        <p className="text-sm text-slate-500">5 families</p>
        <div className="mt-4 space-y-2">
          {[
            ["Football camp · week of 15 June", "2 friends going"],
            ["Art workshop · week of 22 June", "1 friend going"],
          ].map(([a, b]) => (
            <div key={a} className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3 text-sm">
              <span className="font-medium text-slate-800">{a}</span>
              <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800">{b}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-4 rounded-3xl bg-slate-900 p-8 text-white sm:grid-cols-2">
        <div className="flex gap-3">
          <Lock className="h-5 w-5 shrink-0 text-violet-300" aria-hidden />
          <p className="text-sm text-slate-200"><strong className="text-white">Private by default.</strong> Groups are invite-only and nothing is ever public.</p>
        </div>
        <div className="flex gap-3">
          <EyeOff className="h-5 w-5 shrink-0 text-violet-300" aria-hidden />
          <p className="text-sm text-slate-200"><strong className="text-white">You decide what’s shared.</strong> Only the activities you pick, shown with your child’s first name – no ages, photos or addresses.</p>
        </div>
      </div>
    </div>
  );
}
