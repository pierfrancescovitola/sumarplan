export default function Loading() {
  return (
    <div className="mx-auto max-w-2xl animate-pulse space-y-6" aria-busy>
      <div className="h-2 rounded-full bg-slate-200" />
      <div className="h-10 w-3/4 rounded-xl bg-slate-200" />
      <div className="h-28 rounded-3xl bg-slate-200/70" />
    </div>
  );
}
