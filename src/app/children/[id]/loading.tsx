export default function Loading() {
  return (
    <div className="mx-auto max-w-3xl animate-pulse space-y-6" aria-busy>
      <div className="h-9 w-72 rounded-lg bg-slate-200" />
      {[0, 1, 2].map((i) => <div key={i} className="h-48 rounded-2xl bg-slate-200/60" />)}
    </div>
  );
}
