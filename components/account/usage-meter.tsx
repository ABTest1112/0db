export function UsageMeter({
  label,
  used,
  limit,
  hint,
}: {
  label: string;
  used: number;
  limit: number;
  hint?: string;
}) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : used > 0 ? 100 : 0;
  const tone = pct >= 100 ? "bg-red-500" : pct >= 80 ? "bg-amber-500" : "bg-ink";

  return (
    <div className="rounded-[20px] border border-line/50 bg-card p-5 shadow-sm">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{label}</h3>
        <span className="text-xs text-placeholder tabular-nums">{pct}%</span>
      </div>
      <p className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-ink tabular-nums">
        {used}
        <span className="text-base font-medium text-muted"> / {limit}</span>
      </p>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.min(used, limit)}
        className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-card-2"
      >
        <div className={`h-full rounded-full transition-[width] ${tone}`} style={{ width: `${pct}%` }} />
      </div>
      {hint && <p className="mt-3 text-xs text-muted">{hint}</p>}
    </div>
  );
}
