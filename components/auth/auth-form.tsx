"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { safeRedirect } from "@/components/auth/safe-redirect";

const input =
  "w-full rounded-2xl border border-line/50 bg-card-3 px-4 py-3 text-[15px] text-ink placeholder:text-placeholder outline-none transition focus:border-ink focus:bg-card focus:ring-2 focus:ring-ink/10";
const label = "mb-1.5 block text-xs font-medium uppercase tracking-[0.14em] text-muted";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const params = useSearchParams();
  const requested = safeRedirect(params.get("redirect"), "");
  const redirect = requested || "/studio";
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
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Something went wrong. Please try again.");
      router.replace(redirect);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setPending(false);
    }
  }

  return (
    <>
      <form onSubmit={onSubmit} className="space-y-4">
        {isSignup && (
          <div>
            <label htmlFor="a-name" className={label}>
              Name
            </label>
            <input id="a-name" name="name" autoComplete="name" maxLength={100} className={input} placeholder="Artist name" />
          </div>
        )}
        <div>
          <label htmlFor="a-email" className={label}>
            Email
          </label>
          <input
            id="a-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            maxLength={254}
            className={input}
            placeholder="you@example.com"
          />
        </div>
        <div>
          <label htmlFor="a-password" className={label}>
            Password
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
            placeholder={isSignup ? "At least 8 characters" : "Your password"}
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
          {isSignup ? (pending ? "Creating account…" : "Create account") : pending ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        {isSignup ? "Already have an account? " : "New to 0dB.studio? "}
        <Link href={switchHref} className="font-medium text-ink underline-offset-4 hover:underline">
          {isSignup ? "Sign in" : "Create an account"}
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
