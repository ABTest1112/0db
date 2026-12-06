import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getMessages } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/config";
import { getAppUser, getDashboard, safely, type DashboardData } from "@/lib/studio/server/library";
import { ProjectsBrowser, NewVideoButton } from "@/components/studio/library";
import { ExportsList } from "@/components/app-shell/exports-list";
import { PageBody, Panel, pillPrimary, pillSecondary } from "@/components/app-shell/page-header";
import { ShellIcon } from "@/components/app-shell/icons";
import { PageSpinner } from "@/components/studio/page-spinner";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages("app")).meta.dashboard };
}

export default function DashboardPage() {
  return (
    <PageBody>
      <Suspense fallback={<PageSpinner />}>
        <Dashboard />
      </Suspense>
    </PageBody>
  );
}

const EMPTY: DashboardData = {
  plan: "free",
  projects: [],
  exports: [],
  usage: { used: 0, limit: 0, remaining: 0 },
  exportsToday: 0,
  dailyGoal: 0,
  tiktok: { usernames: [], limit: 0 },
};

async function Dashboard() {
  const user = await getAppUser("/dashboard");
  const data = user ? await safely(() => getDashboard(user), EMPTY) : EMPTY;
  const m = await getMessages("app");
  const paid = data.plan !== "free";
  const goalPct = data.dailyGoal ? Math.min(100, Math.round((data.exportsToday / data.dailyGoal) * 100)) : 0;

  return (
    <div className="space-y-8">
      <ProjectsBrowser initial={data.projects} variant="recent" limit={9} />

      <div className="grid gap-3 lg:grid-cols-3">
        <Panel label={m.dashboard.goal.label}>
          <p className="mt-3 text-4xl font-semibold tracking-[-0.04em] text-ink tabular-nums">
            {data.exportsToday}
            <span className="text-xl font-medium text-muted"> / {data.dailyGoal}</span>
          </p>
          {paid ? (
            <>
              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-card-2">
                <div className="h-full rounded-full bg-ink" style={{ width: `${goalPct}%` }} />
              </div>
              <p className="mt-3 text-sm text-muted">
                {goalPct >= 100
                  ? m.dashboard.goal.reached
                  : fmt(m.dashboard.goal.paid, { limit: data.usage.limit, daily: data.dailyGoal, left: data.usage.remaining })}
              </p>
            </>
          ) : (
            <>
              <p className="mt-3 text-sm text-muted">{m.dashboard.goal.free}</p>
              <div className="mt-auto pt-5">
                <Link href="/pricing" className={pillSecondary}>
                  {m.common.seePlans}
                </Link>
              </div>
            </>
          )}
        </Panel>

        <Panel label={m.dashboard.tiktok.label}>
          {!paid ? (
            <>
              <p className="mt-3 text-sm text-muted">{m.dashboard.tiktok.free}</p>
              <div className="mt-auto pt-5">
                <Link href="/pricing" className={pillSecondary}>
                  {m.common.seePlans}
                </Link>
              </div>
            </>
          ) : data.tiktok.usernames.length ? (
            <>
              <p className="mt-3 text-sm font-medium text-ink">
                {fmt(m.dashboard.tiktok.connected, { n: data.tiktok.usernames.length, limit: data.tiktok.limit })}
              </p>
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {data.tiktok.usernames.map((u) => (
                  <li key={u} dir="ltr" className="rounded-full bg-card-2 px-2.5 py-1 text-xs font-medium text-ink-2">
                    @{u}
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-5">
                <Link href="/manager" className={pillSecondary}>
                  {m.dashboard.tiktok.open}
                </Link>
              </div>
            </>
          ) : (
            <>
              <p className="mt-3 text-sm text-muted">{m.dashboard.tiktok.none}</p>
              <div className="mt-auto pt-5">
                <Link href="/manager" className={pillPrimary}>
                  <ShellIcon name="tiktok" className="h-4 w-4" />
                  {m.dashboard.tiktok.connect}
                </Link>
              </div>
            </>
          )}
        </Panel>

        <Panel>
          <h2 className="text-lg font-semibold tracking-[-0.02em] text-ink">
            {data.projects.length ? m.dashboard.first.titleMore : m.dashboard.first.title}
          </h2>
          <p className="mt-1.5 text-sm text-muted">{m.dashboard.first.body}</p>
          <div className="mt-auto pt-5">
            <NewVideoButton />
          </div>
        </Panel>
      </div>

      <Panel>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-[-0.02em] text-ink">{m.dashboard.exports.title}</h2>
            <p className="mt-0.5 text-sm text-muted">{m.dashboard.exports.subtitle}</p>
          </div>
          <Link href="/exports" className={pillSecondary}>
            {m.common.allExports}
          </Link>
        </div>
        <div className="mt-5">
          <ExportsList items={data.exports} paid={paid} compact />
        </div>
      </Panel>
    </div>
  );
}
