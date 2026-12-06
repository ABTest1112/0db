"use client";

import { useState, type FormEvent } from "react";
import { useMessages } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { site } from "@/lib/site";

const input =
  "w-full rounded-2xl border border-line/50 bg-card-3 px-4 py-3 text-[15px] text-ink placeholder:text-placeholder outline-none transition focus:border-ink focus:bg-card focus:ring-2 focus:ring-ink/10";
const label = "mb-1.5 block text-xs font-medium uppercase tracking-[0.14em] text-muted rtl:text-[13px] rtl:tracking-normal";

export function ContactForm() {
  const m = useMessages("marketing").contact;
  const errors: Record<string, string> = m.errors;
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
    setError(null);
    setStatus("sending");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = (await res.json().catch(() => ({}))) as { code?: string };
      if (!res.ok) {
        const text = json.code && json.code in errors ? errors[json.code] : errors.generic;
        setError(fmt(text, { email: site.supportEmail }));
        setStatus("idle");
        return;
      }
      form.reset();
      setStatus("sent");
    } catch {
      setError(errors.generic);
      setStatus("idle");
    }
  }

  if (status === "sent") {
    return (
      <div role="status" className="py-6 text-center">
        <p className="text-2xl font-semibold tracking-[-0.03em] text-ink rtl:tracking-normal">{m.form.sentTitle}</p>
        <p className="mt-2 text-muted">{m.form.sentBody}</p>
        <button
          type="button"
          onClick={() => setStatus("idle")}
          className="mt-6 text-sm font-medium text-ink underline underline-offset-4"
        >
          {m.form.another}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="c-name" className={label}>
            {m.form.name}
          </label>
          <input id="c-name" name="name" required maxLength={100} autoComplete="name" dir="auto" className={input} />
        </div>
        <div>
          <label htmlFor="c-email" className={label}>
            {m.form.email}
          </label>
          <input
            id="c-email"
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="email"
            dir="ltr"
            className={`${input} rtl:text-end`}
          />
        </div>
      </div>
      <div>
        <label htmlFor="c-message" className={label}>
          {m.form.message}
        </label>
        <textarea
          id="c-message"
          name="message"
          required
          minLength={10}
          maxLength={5000}
          rows={6}
          dir="auto"
          className={`${input} resize-y`}
          placeholder={m.form.placeholder}
        />
      </div>
      {/* Honeypot: hidden from people, irresistible to bots. */}
      <div aria-hidden className="absolute -start-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="c-company">Company</label>
        <input id="c-company" name="company" tabIndex={-1} autoComplete="off" />
      </div>
      {error && (
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={status === "sending"}
        className="inline-flex items-center justify-center gap-2 rounded-full bg-accent px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-accent-fg transition hover:bg-black active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 rtl:text-[13px] rtl:tracking-normal"
      >
        {status === "sending" ? m.form.sending : m.form.send}
      </button>
    </form>
  );
}
