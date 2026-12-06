import type { ReactNode } from "react";

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-3xl font-semibold tracking-[-0.035em] text-ink sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageBody({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-6xl pt-2 sm:pt-4">{children}</div>;
}

export function Panel({ label, children, className = "" }: { label?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`flex flex-col rounded-[24px] border border-line/50 bg-card p-5 sm:p-6 ${className}`}>
      {label && <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</h2>}
      {children}
    </section>
  );
}

export const pillPrimary =
  "inline-flex h-10 items-center justify-center gap-2 rounded-full bg-ink px-5 text-xs font-semibold uppercase tracking-[0.12em] text-white shadow-sm transition hover:bg-black";
export const pillSecondary =
  "inline-flex h-10 items-center justify-center gap-2 rounded-full border border-line/60 bg-card px-5 text-xs font-semibold uppercase tracking-[0.12em] text-ink shadow-sm transition hover:bg-card-3";
