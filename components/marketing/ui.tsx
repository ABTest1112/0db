import type { ReactNode } from "react";

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 ${className}`}>{children}</div>;
}

export function Eyebrow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <p className={`text-xs font-medium uppercase tracking-[0.16em] text-muted rtl:text-[13px] rtl:tracking-normal ${className}`}>
      {children}
    </p>
  );
}

export function SectionTitle({
  children,
  className = "",
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <h2
      id={id}
      className={`mt-4 text-[44px] font-semibold leading-[0.95] tracking-[-0.04em] text-ink text-balance sm:text-6xl rtl:leading-[1.05] rtl:tracking-[-0.01em] ${className}`}
    >
      {children}
    </h2>
  );
}

export const pillDark =
  "inline-flex items-center justify-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-medium text-accent-fg transition hover:bg-black active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-disabled disabled:text-muted";

export const pillLight =
  "inline-flex items-center justify-center gap-2 rounded-full border border-line/60 bg-card px-5 py-2.5 text-sm font-medium text-ink shadow-sm transition hover:bg-card-3 active:scale-[0.98]";

export const card = "rounded-[22px] border border-line/40 bg-card shadow-[0_1px_2px_rgba(25,26,30,0.05),0_12px_32px_-18px_rgba(25,26,30,0.25)]";
