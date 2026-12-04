export default function Loading() {
  return (
    <div className="animate-pulse space-y-6" aria-busy>
      <div className="h-9 w-72 rounded-lg bg-slate-200" />
      <div className="flex gap-2">{[0, 1, 2].map((i) => <div key={i} className="h-10 w-28 rounded-full bg-slate-200/70" />)}</div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-20 rounded-2xl bg-slate-200/60" />)}</div>
      <div className="h-[480px] rounded-3xl bg-slate-200/50" />
    </div>
  );
}
