"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
};

export function Button({ variant = "secondary", size = "md", className, ...rest }: BtnProps) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        "inline-flex select-none items-center justify-center gap-2 rounded-full font-medium transition disabled:cursor-not-allowed disabled:opacity-45",
        size === "sm" && "h-8 px-3.5 text-[13px]",
        size === "md" && "h-10 px-5 text-sm",
        size === "lg" && "h-12 px-7 text-[15px]",
        variant === "primary" && "bg-ink text-white shadow-sm hover:bg-black active:scale-[0.98]",
        variant === "secondary" && "border border-line/60 bg-card text-ink shadow-sm hover:bg-card-3 active:scale-[0.98]",
        variant === "ghost" && "text-ink-2 hover:bg-black/5",
        variant === "danger" && "border border-red-200 bg-white text-red-600 hover:bg-red-50",
        className,
      )}
    />
  );
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx("text-[11px] font-semibold uppercase tracking-[0.14em] text-muted", className)}>{children}</p>;
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("rounded-[20px] border border-line/40 bg-card", className)}>{children}</div>;
}

export function Chip({
  active,
  onClick,
  children,
  disabled,
  title,
  className,
}: {
  active?: boolean;
  onClick?: () => void;
  children: ReactNode;
  disabled?: boolean;
  title?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition disabled:opacity-40",
        active ? "border-ink bg-ink text-white" : "border-line/50 bg-card text-ink-2 hover:border-line-strong hover:text-ink",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  className,
}: {
  value: T;
  options: { id: T; label: ReactNode; title?: string }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={cx("inline-flex rounded-full border border-line/40 bg-card-2 p-1", className)}>
      {options.map((o) => (
        <button
          key={String(o.id)}
          type="button"
          title={o.title}
          onClick={() => onChange(o.id)}
          className={cx(
            "rounded-full px-3.5 py-1.5 text-[13px] font-medium transition",
            o.id === value ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode }) {
  return (
    <label className="inline-flex cursor-pointer select-none items-center gap-2.5 text-sm text-ink-2">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx("relative h-6 w-10 rounded-full transition", checked ? "bg-ink" : "bg-disabled")}
      >
        <span
          className={cx(
            "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all",
            checked ? "left-[18px]" : "left-0.5",
          )}
        />
      </button>
      {label}
    </label>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cx("inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent", className)}
    />
  );
}

export function Notice({
  tone = "info",
  children,
  className,
}: {
  tone?: "info" | "error" | "warn" | "success";
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cx(
        "rounded-2xl border px-4 py-3 text-sm leading-relaxed",
        tone === "info" && "border-line/40 bg-card-3 text-ink-2",
        tone === "error" && "border-red-200 bg-red-50 text-red-700",
        tone === "warn" && "border-amber-200 bg-amber-50 text-amber-800",
        tone === "success" && "border-emerald-200 bg-emerald-50 text-emerald-800",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cx("h-1.5 w-full overflow-hidden rounded-full bg-card-2", className)}>
      <div className="h-full rounded-full bg-ink transition-[width] duration-200" style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%` }} />
    </div>
  );
}

export function RegenIcon({ spinning, className }: { spinning?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cx("h-4 w-4", spinning && "animate-spin", className)} fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="var(--regen-ring)" strokeWidth="2.5" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function Modal({
  open,
  onClose,
  children,
  title,
  className,
}: {
  open: boolean;
  onClose?: () => void;
  children: ReactNode;
  title?: ReactNode;
  className?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-sm"
      onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}
    >
      <div role="dialog" aria-modal className={cx("w-full max-w-md rounded-[24px] bg-card p-6 shadow-2xl", className)}>
        {title && <h2 className="mb-3 text-lg font-semibold tracking-tight text-ink">{title}</h2>}
        {children}
      </div>
    </div>
  );
}

export function Icon({ name, className }: { name: IconName; className?: string }) {
  const p = ICONS[name];
  return (
    <svg viewBox="0 0 24 24" className={cx("h-4 w-4", className)} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {p}
    </svg>
  );
}

const ICONS = {
  play: <path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none" />,
  pause: (
    <>
      <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
      <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
    </>
  ),
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  heartFill: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="currentColor" />,
  edit: <path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />,
  download: <path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 20h14" />,
  trash: <path d="M5 7h14M10 7V5h4v2m-7 0l1 12h8l1-12" />,
  volume: <path d="M4 10v4h4l5 4V6L8 10zM16 9a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12" />,
  mute: <path d="M4 10v4h4l5 4V6L8 10zM17 10l4 4m0-4l-4 4" />,
  loop: <path d="M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3m16-3v2a4 4 0 0 1-4 4H4" />,
  phone: <rect x="7" y="2.5" width="10" height="19" rx="2.5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  back: <path d="M15 5l-7 7 7 7" />,
  undo: <path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />,
  redo: <path d="M15 14l5-5-5-5m5 5H10a6 6 0 0 0 0 12h3" />,
  upload: <path d="M12 20V9m0 0l-4.5 4.5M12 9l4.5 4.5M5 4h14" />,
  music: <path d="M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm11-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" />,
  check: <path d="M5 12.5l4.5 4.5L19 7" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  scissors: <path d="M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm0 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12" />,
  settings: <path d="M4 7h10m4 0h2M4 17h4m4 0h8M14 4v6m-6 4v6" />,
} as const;

export type IconName = keyof typeof ICONS;
