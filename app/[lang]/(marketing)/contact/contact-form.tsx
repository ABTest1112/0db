"use client";

import { useState, type FormEvent } from "react";

const input =
  "w-full rounded-2xl border border-line/50 bg-card-3 px-4 py-3 text-[15px] text-ink placeholder:text-placeholder outline-none transition focus:border-ink focus:bg-card focus:ring-2 focus:ring-ink/10";
const label = "mb-1.5 block text-xs font-medium uppercase tracking-[0.14em] text-muted";

export function ContactForm() {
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
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Something went wrong. Please try again.");
      form.reset();
      setStatus("sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setStatus("idle");
    }
  }

  if (status === "sent") {
    return (
      <div role="status" className="py-6 text-center">
        <p className="text-2xl font-semibold tracking-[-0.03em] text-ink">Message sent.</p>
        <p className="mt-2 text-muted">Thanks for reaching out. We read everything and will reply by email.</p>
        <button
          type="button"
          onClick={() => setStatus("idle")}
          className="mt-6 text-sm font-medium text-ink underline underline-offset-4"
        >
          Send another
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="c-name" className={label}>
            Name
          </label>
          <input id="c-name" name="name" required maxLength={100} autoComplete="name" className={input} />
        </div>
        <div>
          <label htmlFor="c-email" className={label}>
            Email
          </label>
          <input
            id="c-email"
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="email"
            className={input}
          />
        </div>
      </div>
      <div>
        <label htmlFor="c-message" className={label}>
          Message
        </label>
        <textarea
          id="c-message"
          name="message"
          required
          minLength={10}
          maxLength={5000}
          rows={6}
          className={`${input} resize-y`}
          placeholder="Tell us what happened, or what you'd like to see."
        />
      </div>
      {/* Honeypot: hidden from people, irresistible to bots. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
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
        className="inline-flex items-center justify-center gap-2 rounded-full bg-accent px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-accent-fg transition hover:bg-black active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {status === "sending" ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
