import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { redirect, unstable_rethrow } from "next/navigation";
import { features } from "@/lib/env";
import { getCurrentUser } from "@/lib/auth/session";
import { getLimits } from "@/lib/usage";
import { getPlan } from "@/lib/plans";
import { fmt } from "@/lib/i18n/config";
import { getMessages } from "@/lib/i18n/server";
import { PlanCard } from "@/components/account/plan-card";
import { UsageMeter } from "@/components/account/usage-meter";
import { QuickLinks } from "@/components/account/quick-links";
import { CheckoutBanner } from "@/components/account/checkout-banner";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages("account")).meta.title };
}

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
  const m = await getMessages("account");
  const plans = (await getMessages("pricing")).plans;

  if (!features.db) {
    const [before, after] = m.notConfigured.body.split("{code}");
    return (
      <Notice title={m.notConfigured.title} back={m.backHome}>
        {before}
        <code dir="ltr" className="rounded bg-card-2 px-1.5 py-0.5 text-xs">
          DATABASE_URL
        </code>
        {after}
      </Notice>
    );
  }

  let user: Awaited<ReturnType<typeof getCurrentUser>> = null;
  try {
    user = await getCurrentUser();
  } catch (err) {
    unstable_rethrow(err);
    console.error("Account: couldn't load user", err);
    return (
      <Notice title={m.loadError.title} back={m.backHome}>
        {m.loadError.body}
      </Notice>
    );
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
            {fmt(m.hi, { name: firstName })}
          </h1>
          <p dir="ltr" className="mt-3 truncate text-start text-sm text-muted rtl:text-end">
            {user.email}
          </p>
        </div>
        <form action="/api/auth/logout" method="post">
          <button
            type="submit"
            className="inline-flex h-10 items-center justify-center rounded-full border border-line/60 bg-card px-5 text-xs font-semibold uppercase tracking-[0.14em] text-ink-2 shadow-sm transition hover:bg-card-3 hover:text-ink"
          >
            {m.logout}
          </button>
        </form>
      </header>

      {checkout === "success" && <CheckoutBanner planName={plans[plan.id]} confirmed={plan.id !== "free"} />}

      <PlanCard user={user} demo={features.demoBilling} />

      <section>
        <h2 className="mb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{m.sections.usage}</h2>
        {limits ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <UsageMeter
              label={m.meters.exports}
              used={limits.exports.used}
              limit={limits.exports.limit}
              hint={limits.exports.limit === 0 ? m.meters.exportsFree : fmt(m.meters.exportsHint, { n: limits.exports.remaining })}
            />
            <UsageMeter label={m.meters.songs} used={limits.songs.used} limit={limits.songs.limit} />
            <UsageMeter
              label={m.meters.tiktok}
              used={limits.tiktokAccounts.used}
              limit={limits.tiktokAccounts.limit}
              hint={limits.tiktokAccounts.limit === 0 ? m.meters.tiktokHint : undefined}
            />
          </div>
        ) : (
          <p className="rounded-[20px] border border-line/50 bg-card p-5 text-sm text-muted">{m.usageUnavailable}</p>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{m.sections.jumpBack}</h2>
        <QuickLinks />
      </section>
    </div>
  );
}

function Notice({ title, back, children }: { title: string; back: string; children: ReactNode }) {
  return (
    <div className="rounded-[24px] border border-line/50 bg-card p-8 shadow-sm">
      <h1 className="text-2xl font-semibold tracking-[-0.03em] text-ink">{title}</h1>
      <p className="mt-2 text-sm text-muted">{children}</p>
      <Link
        href="/"
        className="mt-6 inline-flex h-10 items-center justify-center rounded-full border border-line/60 bg-card px-5 text-xs font-semibold uppercase tracking-[0.14em] text-ink shadow-sm transition hover:bg-card-3"
      >
        {back}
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
