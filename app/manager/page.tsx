import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SetupCard, UpsellCard } from "@/components/manager/cards";
import { ManagerApp, type ManagerFlash } from "@/components/manager/manager-app";
import { getCurrentUser } from "@/lib/auth/session";
import { features } from "@/lib/env";
import { demoData } from "@/lib/manager/demo";
import { getLibrary, getWeekView, listAccountSummaries } from "@/lib/manager/queries";
import { getPlan } from "@/lib/plans";
import { redirectUri } from "@/lib/tiktok/oauth";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function ManagerPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-6 lg:px-8">
      <header className="max-w-2xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Manager</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          Post every day, without the daily work.
        </h1>
        <p className="mt-3 text-sm text-muted sm:text-base">
          Link your batches to your TikTok accounts and pick a week of videos at once. Manager sends one a day to each
          account&apos;s TikTok inbox, ready for you to post.
        </p>
        <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-card px-3 py-1 text-xs text-muted ring-1 ring-line/30">
          <span className="h-1.5 w-1.5 rounded-full bg-placeholder" />
          Instagram coming soon.
        </p>
      </header>
      <div className="mt-8">
        <Suspense fallback={<ManagerSkeleton />}>
          <ManagerContent searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

function first(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

function flashFrom(sp: Record<string, string | string[] | undefined>, accountLimit: number): ManagerFlash | null {
  if (first(sp.connected) === "1") {
    return { title: "TikTok account connected", body: "Schedule a week of videos to get started." };
  }
  switch (first(sp.error)) {
    case undefined:
      return null;
    case "limit":
      return {
        title: "Account limit reached",
        body: `Your plan links up to ${accountLimit} TikTok account${accountLimit === 1 ? "" : "s"}. Upgrade on the pricing page for more.`,
        tone: "error",
      };
    case "upgrade":
      return { title: "Manager is part of Artist and Pro", body: "Upgrade to link TikTok accounts.", tone: "error" };
    case "denied":
      return { title: "TikTok connection cancelled", tone: "error" };
    case "state":
      return { title: "That connection attempt expired", body: "Start again from this page.", tone: "error" };
    case "scope":
      return { title: "Video uploads weren't allowed", body: "Reconnect and keep the video upload permission on.", tone: "error" };
    case "not_configured":
    case "no_db":
      return { title: "TikTok isn't configured yet", body: "See the setup steps on this page.", tone: "error" };
    default:
      return { title: "Couldn't connect to TikTok", body: "Try again in a moment.", tone: "error" };
  }
}

async function ManagerContent({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const now = new Date();
  const setup = !features.tiktok ? <SetupCard redirectUri={redirectUri()} dbReady={features.db} /> : null;

  if (!features.db) {
    const demo = demoData(now);
    return (
      <div className="space-y-6">
        {setup ?? <SetupCard redirectUri={redirectUri()} dbReady={false} />}
        <DemoApp demo={demo} tiktokEnabled={features.tiktok} />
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
        <DemoApp demo={demoData(now)} tiktokEnabled={features.tiktok} />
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
        accounts={features.tiktok || accounts.length ? accounts : demoData(now).accounts}
        limit={{ used: accounts.length, limit: plan.tiktokAccounts }}
        library={library}
        initialWeek={week ?? (features.tiktok ? null : demoData(now).week)}
        initialAccountId={selected?.id ?? (features.tiktok ? null : "demo-account-1")}
        flash={flashFrom(sp, plan.tiktokAccounts)}
      />
    </div>
  );
}

function DemoApp({ demo, tiktokEnabled }: { demo: ReturnType<typeof demoData>; tiktokEnabled: boolean }) {
  return (
    <div className="relative">
      <span className="absolute -top-3 right-4 z-10 rounded-full bg-ink px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white">
        Preview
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
