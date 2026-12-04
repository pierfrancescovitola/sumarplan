"use client";
import { useActionState, useState, useTransition } from "react";
import { reportIncorrect, verifyCourseAction, type ActionState } from "@/app/actions";
import { btn, input, label } from "./ui";

export function VerifyNowButton({ courseId }: { courseId: number }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ status: string; message: string } | null>(null);
  return (
    <div className="space-y-1">
      <button
        className={btn.small}
        disabled={pending}
        onClick={() => start(async () => setResult(await verifyCourseAction(courseId)))}
      >
        {pending ? "Checking with the provider…" : "↻ Check again now"}
      </button>
      {result && (
        <p className={`text-xs ${result.status === "success" ? "text-emerald-700" : result.status === "failed" ? "text-rose-700" : "text-amber-700"}`} role="status">
          {result.message}
        </p>
      )}
    </div>
  );
}

const FIELDS = ["Dates", "Times", "Price", "Ages", "Location", "Availability", "Registration link", "Activity was cancelled", "Other"];

export function ReportForm({ courseId }: { courseId: number }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(reportIncorrect, null);
  if (state?.ok) return <p className="text-sm font-medium text-emerald-700" role="status">{state.message}</p>;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="courseId" value={courseId} />
      <div>
        <label className={label} htmlFor="field">What is wrong?</label>
        <select id="field" name="field" className={`${input} mt-1`}>
          {FIELDS.map((f) => <option key={f}>{f}</option>)}
        </select>
      </div>
      <div>
        <label className={label} htmlFor="message">Details</label>
        <textarea id="message" name="message" rows={3} className={`${input} mt-1`} placeholder="E.g. the provider’s site says week 2 starts on 21 June." />
      </div>
      {state?.message && <p className="text-sm text-rose-700">{state.message}</p>}
      <button className={btn.secondary} disabled={pending}>{pending ? "Sending…" : "Send report"}</button>
    </form>
  );
}
