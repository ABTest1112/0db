"use client";

import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cx } from "../ui";

// Portal dialog shell: Esc / backdrop close, focus moves in on open and back out on close.
export function Dialog({
  open,
  onClose,
  label,
  labelledBy,
  className,
  overlayClassName,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label?: string;
  labelledBy?: string;
  className?: string;
  overlayClassName?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const first = el?.querySelector<HTMLElement>("[data-autofocus], input, textarea, button");
    (first ?? el)?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close.current();
      }
    };
    el?.addEventListener("keydown", onKey);
    return () => {
      el?.removeEventListener("keydown", onKey);
      prev?.focus?.({ preventScroll: true });
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div
      className={cx("fixed inset-0 z-[60] flex items-center justify-center bg-black/35 p-3 backdrop-blur-[2px] sm:p-6", overlayClassName)}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal
        aria-label={label}
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={cx("relative max-h-full w-full overflow-hidden rounded-[24px] bg-card shadow-2xl outline-none", className)}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function CloseButton({ onClick, label, className }: { onClick: () => void; label: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink transition hover:bg-black/5", className)}
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  );
}

export function PillButton({
  variant = "outline",
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "black" | "outline" | "white" }) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        "inline-flex h-9 shrink-0 select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-xs font-semibold uppercase tracking-[0.06em] transition disabled:cursor-not-allowed disabled:opacity-40",
        variant === "black" && "bg-ink text-white hover:bg-black",
        variant === "outline" && "border border-line/60 bg-card text-ink hover:bg-card-3",
        variant === "white" && "bg-card text-ink shadow-sm hover:bg-card-3",
        className,
      )}
    />
  );
}

export function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx("text-[11px] font-semibold uppercase tracking-[0.14em] text-muted", className)}>{children}</p>;
}
