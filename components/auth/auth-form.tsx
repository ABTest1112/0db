"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { safeRedirect } from "@/components/auth/safe-redirect";
import { useMessages } from "@/lib/i18n/client";
import type { Dictionary } from "@/lib/i18n/messages";

const input =
  "w-full rounded-2xl border border-line/50 bg-card-3 px-4 py-3 text-[15px] text-ink placeholder:text-placeholder outline-none transition focus:border-ink focus:bg-card focus:ring-2 focus:ring-ink/10";
const label = "mb-1.5 block text-xs font-medium uppercase tracking-[0.14em] text-muted";

type Errors = Dictionary["auth"]["errors"];

// The API answers in English; show the matching message in the page's language instead.
function errorFor(mode: "login" | "signup", status: number, serverMessage: string | undefined, e: Errors): string {
  if (status === 503) return e.notConfigured;
  if (status === 429) return mode === "login" ? e.tooManyLogin : e.tooManySignup;
  if (status === 409) return e.exists;
  if (mode === "login" && (status === 401 || status === 400)) return e.invalidCredentials;
  if (mode === "signup" && status === 400) return /password/i.test(serverMessage ?? "") ? e.passwordShort : e.invalidEmail;
  return e.generic;
}

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const m = useMessages("auth");
  const router = useRouter();
  const params = useSearchParams();
  const requested = safeRedirect(params.get("redirect"), "");
  const redirect = requested || "/dashboard";
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const isSignup = mode === "signup";
  const switchHref = `${isSignup ? "/auth/login" : "/auth/signup"}${
    requested ? `?redirect=${encodeURIComponent(requested)}` : ""
  }`;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setError(null);
    setPending(true);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setError(errorFor(mode, res.status, json.error, m.errors));
        setPending(false);
        return;
      }
      router.replace(redirect);
      router.refresh();
    } catch {
      setError(m.errors.network);
      setPending(false);
    }
  }

  return (
    <>
      <form onSubmit={onSubmit} className="space-y-4">
        {isSignup && (
          <div>
            <label htmlFor="a-name" className={label}>
              {m.form.name}
            </label>
            <input
              id="a-name"
              name="name"
              autoComplete="name"
              maxLength={100}
              className={input}
              placeholder={m.form.namePlaceholder}
            />
          </div>
        )}
        <div>
          <label htmlFor="a-email" className={label}>
            {m.form.email}
          </label>
          <input
            id="a-email"
            name="email"
            type="email"
            dir="ltr"
            required
            autoComplete="email"
            maxLength={254}
            className={`${input} text-start rtl:text-end`}
            placeholder={m.form.emailPlaceholder}
          />
        </div>
        <div>
          <label htmlFor="a-password" className={label}>
            {m.form.password}
          </label>
          <input
            id="a-password"
            name="password"
            type="password"
            required
            minLength={isSignup ? 8 : 1}
            maxLength={128}
            autoComplete={isSignup ? "new-password" : "current-password"}
            className={input}
            placeholder={isSignup ? m.form.passwordNewPlaceholder : m.form.passwordPlaceholder}
          />
        </div>
        {error && (
          <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent px-6 py-3 text-sm font-medium text-accent-fg transition hover:bg-black active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending && (
            <span className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden />
          )}
          {isSignup ? (pending ? m.form.creating : m.form.create) : pending ? m.form.signingIn : m.form.signIn}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        {isSignup ? m.form.haveAccount : m.form.newHere}{" "}
        <Link href={switchHref} className="font-medium text-ink underline-offset-4 hover:underline">
          {isSignup ? m.form.signIn : m.form.createAccount}
        </Link>
      </p>
    </>
  );
}

export function AuthFormSkeleton({ fields }: { fields: number }) {
  return (
    <div className="space-y-4" aria-hidden>
      {Array.from({ length: fields }, (_, i) => (
        <div key={i}>
          <div className="mb-1.5 h-3 w-16 rounded bg-card-2" />
          <div className="h-[50px] rounded-2xl bg-card-3" />
        </div>
      ))}
      <div className="mt-2 h-[44px] rounded-full bg-disabled" />
    </div>
  );
}
