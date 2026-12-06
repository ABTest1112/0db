"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useMessages } from "@/lib/i18n/client";
import { errorToken, localizeError, type ManagerErrors } from "@/lib/manager/errors";
import type { AccountPillKind } from "@/lib/manager/types";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export const btn = {
  primary:
    "inline-flex items-center justify-center gap-2 rounded-full bg-ink px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-ink-2 disabled:cursor-not-allowed disabled:bg-disabled disabled:text-placeholder",
  secondary:
    "inline-flex items-center justify-center gap-2 rounded-full border border-line/60 bg-card px-4 py-2 text-sm font-medium text-ink shadow-sm transition hover:bg-card-3 disabled:cursor-not-allowed disabled:opacity-50",
  ghost:
    "inline-flex items-center justify-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium text-ink-2 transition hover:bg-card-2 disabled:cursor-not-allowed disabled:opacity-50",
  danger:
    "inline-flex items-center justify-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50",
};

export const eyebrow = "text-[11px] font-semibold uppercase tracking-[0.14em] text-muted rtl:text-xs rtl:tracking-normal";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string; status: number; body?: Record<string, unknown> };

// Turns any API failure into a message in the viewer's language.
function apiErrorText(status: number, json: Record<string, unknown>, errors: ManagerErrors): string {
  if (typeof json.token === "string") return localizeError(json.token, errors);
  if (status === 401) return errors.sign_in;
  if (Array.isArray(json.issues)) return errors.invalid;
  if (json.notConfigured) return errors.tiktok_not_configured;
  if (status >= 500) return errors.generic;
  return typeof json.error === "string" ? json.error : localizeError(errorToken("request_failed", status), errors);
}

export async function apiFetch<T>(
  url: string,
  init: { method?: string; body?: unknown } | undefined,
  errors: ManagerErrors,
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method: init?.method ?? "GET",
      headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) return { ok: false, error: apiErrorText(res.status, json, errors), status: res.status, body: json };
    return { ok: true, data: json as T };
  } catch {
    return { ok: false, error: errors.network, status: 0 };
  }
}

/** `apiFetch` bound to the current locale's error messages. */
export function useApi() {
  const errors = useMessages("manager").errors;
  return useCallback(
    <T,>(url: string, init?: { method?: string; body?: unknown }) => apiFetch<T>(url, init, errors),
    [errors],
  );
}

/** Directional arrow for inline links ("Export first →"), mirrored in RTL. */
export function Arrow() {
  return (
    <span aria-hidden className="inline-block rtl:-scale-x-100">
      →
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  eyebrowText,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrowText?: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const m = useMessages("manager").ui;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 backdrop-blur-sm sm:items-center sm:p-6">
      <button aria-label={m.close} className="absolute inset-0 cursor-default" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx(
          "relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl border border-line/40 bg-card shadow-2xl sm:rounded-3xl",
          wide ? "sm:max-w-4xl" : "sm:max-w-lg",
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line/30 px-6 py-5">
          <div>
            {eyebrowText && <p className={eyebrow}>{eyebrowText}</p>}
            <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink rtl:tracking-normal">{title}</h2>
          </div>
          <button onClick={onClose} className={btn.ghost} aria-label={m.closeDialog}>
            ✕
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line/30 px-6 py-4">{footer}</div>}
      </div>
    </div>
  );
}

export type ToastData = { id: number; title: string; body?: string; tone?: "success" | "error" | "info" };

export function Toast({ toast, onDone }: { toast: ToastData | null; onDone: () => void }) {
  const m = useMessages("manager").ui;
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(onDone, toast.tone === "error" ? 9000 : 6000);
    return () => window.clearTimeout(t);
  }, [toast, onDone]);
  if (!toast) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center px-4">
      <div
        role="status"
        aria-live="polite"
        className={cx(
          "pointer-events-auto flex max-w-md items-start gap-3 rounded-2xl border bg-card px-4 py-3 shadow-xl",
          toast.tone === "error" ? "border-red-200" : "border-line/40",
        )}
      >
        <span
          className={cx(
            "mt-1.5 h-2 w-2 shrink-0 rounded-full",
            toast.tone === "error" ? "bg-red-500" : toast.tone === "info" ? "bg-sky-500" : "bg-emerald-500",
          )}
        />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">{toast.title}</p>
          {toast.body && <p className="mt-0.5 text-sm text-muted">{toast.body}</p>}
        </div>
        <button onClick={onDone} className="ms-2 text-sm text-placeholder hover:text-ink" aria-label={m.dismiss}>
          ✕
        </button>
      </div>
    </div>
  );
}

export function Avatar({ url, name, size = 40 }: { url: string | null; name: string; size?: number }) {
  const [broken, setBroken] = useState(false);
  const initials =
    name
      .replace(/^@/, "")
      .split(/[\s._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase())
      .join("") || "?";
  if (url && !broken) {
    return (
      // TikTok avatar URLs are signed CDN links on many hosts; next/image would need them all allow-listed.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt=""
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className="shrink-0 rounded-full border border-line/30 object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-full bg-linear-to-br from-[#2b2d35] to-[#5a5f6b] text-xs font-semibold text-white"
      style={{ width: size, height: size }}
    >
      {initials}
    </span>
  );
}

const PILL: Record<AccountPillKind, string> = {
  live: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  drafts: "bg-amber-50 text-amber-800 ring-amber-200",
  paused: "bg-card-2 text-muted ring-line/40",
  idle: "bg-card-2 text-muted ring-line/40",
  reconnect: "bg-red-50 text-red-700 ring-red-200",
  failed: "bg-red-50 text-red-700 ring-red-200",
};

export function StatusPill({ kind, label }: { kind: AccountPillKind; label: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1", PILL[kind])}>
      {kind === "live" && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
      {label}
    </span>
  );
}
