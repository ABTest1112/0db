import { Suspense, type ReactNode } from "react";
import { unstable_rethrow } from "next/navigation";
import { SiteHeader, SiteHeaderFallback } from "@/components/site-header";
import { getCurrentUser } from "@/lib/auth/session";
import { getPlan } from "@/lib/plans";
import { getExportUsage } from "@/lib/usage";
import { ShellFrame, SidebarPlanView, type SidebarPlanState } from "./shell-frame";

// Site header on top, collapsible sidebar (Create / Library / Help + plan card) beside the page.
// Safe to nest: an inner AppShell renders only its children.
export function AppShell({ children, defaultCollapsed = false }: { children: ReactNode; defaultCollapsed?: boolean }) {
  return (
    <ShellFrame
      defaultCollapsed={defaultCollapsed}
      header={
        <Suspense fallback={<SiteHeaderFallback wide />}>
          <SiteHeader wide />
        </Suspense>
      }
      plan={
        <Suspense fallback={<div className="h-11 rounded-[18px] bg-card-3" aria-hidden />}>
          <SidebarPlan />
        </Suspense>
      }
    >
      {children}
    </ShellFrame>
  );
}

async function SidebarPlan() {
  let state: SidebarPlanState = { kind: "guest" };
  try {
    const user = await getCurrentUser();
    if (user) {
      const plan = getPlan(user.plan);
      if (plan.id === "free") state = { kind: "free" };
      else {
        const usage = await getExportUsage(user);
        state = { kind: "paid", plan: plan.id, remaining: usage.remaining, limit: usage.limit };
      }
    }
  } catch (err) {
    unstable_rethrow(err);
    console.error("AppShell: couldn't load plan", err);
  }
  return <SidebarPlanView state={state} />;
}
