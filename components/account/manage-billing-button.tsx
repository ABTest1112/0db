"use client";

import { useState } from "react";
import { useMessages } from "@/lib/i18n/client";

export function ManageBillingButton({ label }: { label: string }) {
  const m = useMessages("account").plan;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openPortal() {
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/billing/portal", { method: "POST" });
      const data: { url?: string } = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        window.location.assign(data.url);
        return;
      }
      setError(res.status === 503 ? m.errors.notConfigured : res.status === 404 ? m.errors.noAccount : m.errors.generic);
    } catch {
      setError(m.errors.network);
    }
    setPending(false);
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={openPortal}
        disabled={pending}
        aria-busy={pending}
        className="inline-flex h-11 items-center justify-center rounded-full bg-ink px-6 text-xs font-semibold uppercase tracking-[0.14em] text-white shadow-sm transition hover:-translate-y-px hover:bg-ink/90 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/30 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70 disabled:hover:translate-y-0"
      >
        {pending ? m.opening : label}
      </button>
      {error && (
        <p role="status" className="text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
