export default function Loading() {
  return (
    <div className="animate-pulse space-y-8" aria-busy>
      <div className="h-9 w-64 rounded-lg bg-slate-200" />
      <div className="h-14 max-w-2xl rounded-full bg-slate-200/70" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-80 rounded-3xl bg-slate-200/60" />
        ))}
      </div>
    </div>
  );
}
