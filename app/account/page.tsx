import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect, unstable_rethrow } from "next/navigation";
import { features } from "@/lib/env";
import { getCurrentUser } from "@/lib/auth/session";
import { getLimits } from "@/lib/usage";
import { getPlan } from "@/lib/plans";
import { PlanCard } from "@/components/account/plan-card";
import { UsageMeter } from "@/components/account/usage-meter";
import { QuickLinks } from "@/components/account/quick-links";
import { CheckoutBanner } from "@/components/account/checkout-banner";

export const metadata: Metadata = {
  title: "Account — 0dB.studio",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function AccountPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-20 pt-10 sm:px-6 sm:pt-14 lg:px-8">
      <Suspense fallback={<AccountSkeleton />}>
        <AccountDashboard searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function AccountDashboard({ searchParams }: { searchParams: SearchParams }) {
  const { checkout } = await searchParams;

  if (!features.db) {
    return (
      <Notice title="Accounts aren't set up yet">
        Add <code className="rounded bg-card-2 px-1.5 py-0.5 text-xs">DATABASE_URL</code> to your environment to
        enable sign-in, plans and usage tracking.
      </Notice>
    );
  }

  let user: Awaited<ReturnType<typeof getCurrentUser>> = null;
  try {
    user = await getCurrentUser();
  } catch (err) {
    unstable_rethrow(err);
    console.error("Account: couldn't load user", err);
    return <Notice title="We couldn't load your account">Please refresh the page in a moment.</Notice>;
  }
  if (!user) redirect("/auth/login?redirect=/account");

  let limits: Awaited<ReturnType<typeof getLimits>> | null = null;
  try {
    limits = await getLimits(user);
  } catch (err) {
    unstable_rethrow(err);
    console.error("Account: couldn't load usage", err);
  }

  const firstName = user.name?.trim().split(/\s+/)[0] || user.email.split("@")[0];
  const plan = getPlan(user.plan);

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-5xl font-semibold leading-[0.9] tracking-[-0.045em] text-ink sm:text-6xl lg:text-7xl">
            Hi, {firstName}.
          </h1>
          <p className="mt-3 truncate text-sm text-muted">{user.email}</p>
        </div>
        <form action="/api/auth/logout" method="post">
          <button
            type="submit"
            className="inline-flex h-10 items-center justify-center rounded-full border border-line/60 bg-card px-5 text-xs font-semibold uppercase tracking-[0.14em] text-ink-2 shadow-sm transition hover:bg-card-3 hover:text-ink"
          >
            Log out
          </button>
        </form>
      </header>

      {checkout === "success" && <CheckoutBanner planName={plan.name} confirmed={plan.id !== "free"} />}

      <PlanCard user={user} demo={features.demoBilling} />

      <section>
        <h2 className="mb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Usage</h2>
        {limits ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <UsageMeter
              label="Exports this month"
              used={limits.exports.used}
              limit={limits.exports.limit}
              hint={`${limits.exports.remaining} left · resets on the 1st`}
            />
            <UsageMeter label="Songs stored" used={limits.songs.used} limit={limits.songs.limit} />
            <UsageMeter
              label="TikTok accounts"
              used={limits.tiktokAccounts.used}
              limit={limits.tiktokAccounts.limit}
              hint={limits.tiktokAccounts.limit === 0 ? "Available on Artist and Pro." : undefined}
            />
          </div>
        ) : (
          <p className="rounded-[20px] border border-line/50 bg-card p-5 text-sm text-muted">
            Usage is unavailable right now. Please refresh in a moment.
          </p>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Jump back in</h2>
        <QuickLinks />
      </section>
    </div>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-[24px] border border-line/50 bg-card p-8 shadow-sm">
      <h1 className="text-2xl font-semibold tracking-[-0.03em] text-ink">{title}</h1>
      <p className="mt-2 text-sm text-muted">{children}</p>
      <Link
        href="/"
        className="mt-6 inline-flex h-10 items-center justify-center rounded-full border border-line/60 bg-card px-5 text-xs font-semibold uppercase tracking-[0.14em] text-ink shadow-sm transition hover:bg-card-3"
      >
        Back home
      </Link>
    </div>
  );
}

function AccountSkeleton() {
  return (
    <div className="animate-pulse space-y-8" aria-hidden="true">
      <div className="h-16 w-2/3 rounded-2xl bg-card-2 sm:h-20" />
      <div className="h-44 rounded-[24px] bg-card/70" />
      <div className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-36 rounded-[20px] bg-card/70" />
        ))}
      </div>
    </div>
  );
}
