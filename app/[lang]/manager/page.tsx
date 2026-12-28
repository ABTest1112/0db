import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SetupCard, UpsellCard } from "@/components/manager/cards";
import { ManagerApp, type ManagerFlash } from "@/components/manager/manager-app";
import { getCurrentUser } from "@/lib/auth/session";
import { features } from "@/lib/env";
import { fmt } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/messages";
import { getMessages } from "@/lib/i18n/server";
import { demoData } from "@/lib/manager/demo";
import { getLibrary, getWeekView, listAccountSummaries } from "@/lib/manager/queries";
import { getPlan } from "@/lib/plans";
import { redirectUri } from "@/lib/tiktok/oauth";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type M = Dictionary["manager"];

export default async function ManagerPage({ searchParams }: { searchParams: SearchParams }) {
  const m = await getMessages("manager");
  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-6 lg:px-8">
      <header className="max-w-2xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted rtl:text-xs rtl:tracking-normal">
          {m.page.eyebrow}
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl rtl:tracking-normal">
          {m.page.title}
        </h1>
        <p className="mt-3 text-sm text-muted sm:text-base">{m.page.body}</p>
        <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-card px-3 py-1 text-xs text-muted ring-1 ring-line/30">
          <span className="h-1.5 w-1.5 rounded-full bg-placeholder" />
          {m.page.soon}
        </p>
      </header>
      <div className="mt-8">
        <Suspense fallback={<ManagerSkeleton />}>
          <ManagerContent searchParams={searchParams} m={m} />
        </Suspense>
      </div>
    </div>
  );
}

function first(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

function flashFrom(sp: Record<string, string | string[] | undefined>, accountLimit: number, t: M["flash"]): ManagerFlash | null {
  if (first(sp.connected) === "1") {
    return { title: t.connectedTitle, body: t.connectedBody };
  }
  switch (first(sp.error)) {
    case undefined:
      return null;
    case "limit":
      return {
        title: t.limitTitle,
        body: accountLimit === 1 ? t.limitBodyOne : fmt(t.limitBodyMany, { n: accountLimit }),
        tone: "error",
      };
    case "upgrade":
      return { title: t.upgradeTitle, body: t.upgradeBody, tone: "error" };
    case "denied":
      return { title: t.deniedTitle, tone: "error" };
    case "state":
      return { title: t.stateTitle, body: t.stateBody, tone: "error" };
    case "scope":
      return { title: t.scopeTitle, body: t.scopeBody, tone: "error" };
    case "not_configured":
    case "no_db":
      return { title: t.notConfiguredTitle, body: t.notConfiguredBody, tone: "error" };
    default:
      return { title: t.failedTitle, body: t.failedBody, tone: "error" };
  }
}

async function ManagerContent({ searchParams, m }: { searchParams: SearchParams; m: M }) {
  const sp = await searchParams;
  const now = new Date();
  const demoOf = () => demoData(now, m.demo);
  const setup = !features.tiktok ? <SetupCard redirectUri={redirectUri()} dbReady={features.db} /> : null;

  if (!features.db) {
    return (
      <div className="space-y-6">
        {setup ?? <SetupCard redirectUri={redirectUri()} dbReady={false} />}
        <DemoApp demo={demoOf()} tiktokEnabled={features.tiktok} label={m.page.preview} />
      </div>
    );
  }

  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?redirect=%2Fmanager");
  const plan = getPlan(user.plan);

  if (!plan.manager || plan.tiktokAccounts <= 0) {
    return (
      <div className="space-y-6">
        <UpsellCard />
        {setup}
        <DemoApp demo={demoOf()} tiktokEnabled={features.tiktok} label={m.page.preview} />
      </div>
    );
  }

  const [accounts, library] = await Promise.all([listAccountSummaries(user.id, now), getLibrary(user.id)]);
  const wanted = first(sp.account);
  const selected = accounts.find((a) => a.id === wanted) ?? accounts[0] ?? null;
  const week = selected ? await getWeekView(user.id, selected, undefined, now) : null;

  return (
    <div className="space-y-6">
      {setup}
      <ManagerApp
        mode={features.tiktok ? "live" : "demo"}
        tiktokEnabled={features.tiktok}
        accounts={features.tiktok || accounts.length ? accounts : demoOf().accounts}
        limit={{ used: accounts.length, limit: plan.tiktokAccounts }}
        library={library}
        initialWeek={week ?? (features.tiktok ? null : demoOf().week)}
        initialAccountId={selected?.id ?? (features.tiktok ? null : "demo-account-1")}
        flash={flashFrom(sp, plan.tiktokAccounts, m.flash)}
      />
    </div>
  );
}

function DemoApp({
  demo,
  tiktokEnabled,
  label,
}: {
  demo: ReturnType<typeof demoData>;
  tiktokEnabled: boolean;
  label: string;
}) {
  return (
    <div className="relative">
      <span className="absolute -top-3 end-4 z-10 rounded-full bg-ink px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white rtl:text-xs rtl:tracking-normal">
        {label}
      </span>
      <ManagerApp
        mode="demo"
        tiktokEnabled={tiktokEnabled}
        accounts={demo.accounts}
        limit={{ used: demo.accounts.length, limit: 2 }}
        library={{ batches: [], videos: [] }}
        initialWeek={demo.week}
        initialAccountId={demo.accounts[0].id}
        flash={null}
      />
    </div>
  );
}

function ManagerSkeleton() {
  return (
    <div className="grid animate-pulse gap-6 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <div className="h-72 rounded-3xl bg-card/70" />
      <div className="h-96 rounded-3xl bg-card/70" />
    </div>
  );
}
