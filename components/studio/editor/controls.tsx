"use client";

import type { ReactNode } from "react";
import { cx } from "../ui";

// Small editor-only building blocks (the shared studio primitives in ../ui stay frozen).

export function Label({ children, className, right }: { children: ReactNode; className?: string; right?: ReactNode }) {
  return (
    <div className={cx("mb-2 flex items-center justify-between gap-2", className)}>
      <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">{children}</p>
      {right}
    </div>
  );
}

export function Panel({ children, className, title, right, tour }: { children: ReactNode; className?: string; title?: ReactNode; right?: ReactNode; tour?: string }) {
  return (
    <section data-tour={tour} className={cx("rounded-[22px] border border-line/40 bg-card p-4 shadow-[0_1px_0_rgba(0,0,0,0.02)]", className)}>
      {title && (
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink">{title}</h2>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

// Segmented pill toggle. With `tabs` it is exposed as a tablist.
export function Pills<T extends string>({
  value,
  options,
  onChange,
  label,
  tabs,
  size = "md",
  className,
}: {
  value: T;
  options: { id: T; label: ReactNode; title?: string }[];
  onChange: (v: T) => void;
  label?: string;
  tabs?: boolean;
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <div role={tabs ? "tablist" : "group"} aria-label={label} className={cx("inline-flex rounded-full border border-line/40 bg-card-2 p-0.5", className)}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role={tabs ? "tab" : undefined}
            aria-selected={tabs ? on : undefined}
            aria-pressed={tabs ? undefined : on}
            title={o.title}
            onClick={() => onChange(o.id)}
            className={cx(
              "inline-flex items-center justify-center gap-1.5 rounded-full font-semibold uppercase tracking-[0.08em] transition",
              size === "sm" ? "h-6 px-2.5 text-[10px]" : "h-7 px-3 text-[11px]",
              on ? "bg-ink text-white shadow-sm" : "text-muted hover:text-ink",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function IconBtn({
  label,
  onClick,
  children,
  active,
  disabled,
  className,
  tour,
}: {
  label: string;
  onClick?: () => void;
  children: ReactNode;
  active?: boolean;
  disabled?: boolean;
  className?: string;
  tour?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      data-tour={tour}
      className={cx(
        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition disabled:cursor-not-allowed disabled:opacity-35",
        active ? "border-ink bg-ink text-white" : "border-line/50 bg-card text-ink-2 hover:border-line-strong hover:text-ink",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function PillBtn({
  children,
  onClick,
  primary,
  disabled,
  className,
  title,
  tour,
}: {
  children: ReactNode;
  onClick?: () => void;
  primary?: boolean;
  disabled?: boolean;
  className?: string;
  title?: string;
  tour?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      data-tour={tour}
      className={cx(
        "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 text-[11px] font-semibold uppercase tracking-[0.1em] transition disabled:cursor-not-allowed disabled:opacity-40",
        primary ? "bg-ink text-white shadow-sm hover:bg-black" : "border border-line/50 bg-card text-ink hover:border-line-strong",
        className,
      )}
    >
      {children}
    </button>
  );
}

// Labelled slider showing its value; double-click resets.
export function SliderRow({
  label,
  value,
  min,
  max,
  step,
  onChange,
  onCommit,
  reset,
  display,
  resetHint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  onCommit: () => void;
  reset?: number;
  display?: string;
  resetHint?: string;
}) {
  return (
    <label className="block" title={reset !== undefined ? resetHint : undefined}>
      <span className="mb-1 flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">
        {label}
        <span className="font-mono text-[11px] normal-case tracking-normal text-ink tabular-nums">{display ?? value.toFixed(2)}</span>
      </span>
      <input
        type="range"
        dir="ltr"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={onCommit}
        onKeyUp={onCommit}
        onDoubleClick={() => {
          if (reset === undefined) return;
          onChange(reset);
          onCommit();
        }}
        className="h-1.5 w-full cursor-pointer accent-[#191a1e]"
      />
    </label>
  );
}

const P = {
  help: <path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7M12 17h.01" />,
  classic: (
    <>
      <rect x="3" y="5" width="11" height="14" rx="2" />
      <rect x="16" y="5" width="5" height="14" rx="1.5" />
    </>
  ),
  cinema: (
    <>
      <rect x="3" y="5" width="6" height="14" rx="1.5" />
      <rect x="11" y="3" width="10" height="18" rx="2" />
    </>
  ),
  shuffle: <path d="M4 7h3.5c2 0 3 1 4.5 3.5S14.5 17 16.5 17H20m0 0l-2.5-2.5M20 17l-2.5 2.5M4 17h3.5c1 0 1.7-.3 2.3-.9M14 7.9c.6-.6 1.4-.9 2.5-.9H20m0 0l-2.5-2.5M20 7l-2.5 2.5" />,
  zoomIn: <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zm9 2l-4-4M11 8v6M8 11h6" />,
  zoomOut: <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zm9 2l-4-4M8 11h6" />,
  fullscreen: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  exitFullscreen: <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />,
  maximize: <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" />,
  restore: <path d="M4 14h6v6M20 10h-6V4M10 14l-6 6M14 10l6-6" />,
  split: <path d="M12 3v18M6 8l-3 4 3 4M18 8l3 4-3 4" />,
  toStart: <path d="M6 5v14M18 6l-9 6 9 6z" />,
  toEnd: <path d="M18 5v14M6 6l9 6-9 6z" />,
  film: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4" />
    </>
  ),
  none: <path d="M5 5l14 14M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z" />,
  tiktok: <path d="M14 3v10.5a3.5 3.5 0 1 1-3.5-3.5M14 3c.4 2.6 2.2 4.2 5 4.5" />,
  instagram: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r=".6" fill="currentColor" />
    </>
  ),
  pencil: <path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />,
  hook: <path d="M4 6h16M4 10h10M8 18l-4 0M6 14v8" />,
} as const;

export type EdIconName = keyof typeof P;

export function EdIcon({ name, className }: { name: EdIconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cx("h-4 w-4", className)} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {P[name]}
    </svg>
  );
}
