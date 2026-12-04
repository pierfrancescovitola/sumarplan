"use client";
import { useOptimistic, useTransition } from "react";
import { Heart } from "lucide-react";
import { toggleSavedCourse } from "@/app/actions";

export function SaveButton({ courseId, saved, variant = "icon" }: { courseId: number; saved: boolean; variant?: "icon" | "button" }) {
  const [optimistic, setOptimistic] = useOptimistic(saved);
  const [pending, start] = useTransition();
  const onClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    start(async () => {
      setOptimistic(!optimistic);
      await toggleSavedCourse(courseId);
    });
  };
  const label = optimistic ? "Saved" : "Save";
  if (variant === "button")
    return (
      <button type="button" onClick={onClick} disabled={pending} aria-pressed={optimistic} className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 ring-1 ring-inset ring-slate-300 transition hover:bg-slate-50">
        <Heart className={`h-4 w-4 ${optimistic ? "fill-rose-500 text-rose-500" : ""}`} aria-hidden />
        {label}
      </button>
    );
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={optimistic}
      aria-label={optimistic ? "Remove from saved" : "Save activity"}
      className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-sm ring-1 ring-black/5 transition hover:scale-105"
    >
      <Heart className={`h-[18px] w-[18px] ${optimistic ? "fill-rose-500 text-rose-500" : ""}`} aria-hidden />
    </button>
  );
}
