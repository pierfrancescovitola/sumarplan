"use client";
import { useActionState } from "react";
import { adminLoginAction } from "../actions";
import { Card, btn, input, label } from "@/components/ui";

export default function AdminLogin() {
  const [state, action, pending] = useActionState(adminLoginAction, null);
  return (
    <div className="mx-auto max-w-sm">
      <Card className="p-6">
        <h1 className="text-xl font-semibold text-slate-900">Administrator sign-in</h1>
        <form action={action} className="mt-4 space-y-3">
          <div>
            <label className={label} htmlFor="password">Password</label>
            <input id="password" name="password" type="password" className={`${input} mt-1`} required autoFocus />
          </div>
          {state?.error && <p className="text-sm text-rose-700">{state.error}</p>}
          <button className={btn.primary} disabled={pending}>Sign in</button>
        </form>
      </Card>
    </div>
  );
}
