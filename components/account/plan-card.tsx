import Link from "next/link";
import type { User } from "@/lib/db/schema";
import { getPlan } from "@/lib/plans";
import { ManageBillingButton } from "@/components/account/manage-billing-button";

const dateFmt = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

const BADGE: Record<string, { label: string; className: string }> = {
  trialing: { label: "Trialing", className: "border-sky-200 bg-sky-50 text-sky-800" },
  active: { label: "Active", className: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  canceled: { label: "Canceled", className: "border-line/60 bg-card-2 text-ink-2" },
  past_due: { label: "Past due", className: "border-amber-200 bg-amber-50 text-amber-900" },
  incomplete: { label: "Pending payment", className: "border-amber-200 bg-amber-50 text-amber-900" },
};

function periodLine(user: User): string | null {
  const date = user.currentPeriodEnd ? dateFmt.format(user.currentPeriodEnd) : null;
  const paid = user.plan !== "free";
  switch (user.subscriptionStatus) {
    case "trialing":
      return date ? `Trial ends ${date}` : "Free trial";
    case "active":
      return date ? `Renews ${date}` : null;
    case "past_due":
      return "Your last payment failed — update your card to keep access.";
    case "canceled":
      if (!date) return paid ? "Won't renew" : null;
      return paid ? `Access until ${date}` : `Ended ${date}`;
    case "incomplete":
      return "Waiting for payment confirmation.";
    default:
      return null;
  }
}

export function PlanCard({ user, demo = false }: { user: User; demo?: boolean }) {
  const plan = getPlan(user.plan);
  const badge = user.subscriptionStatus ? BADGE[user.subscriptionStatus] : undefined;
  const line = periodLine(user);
  const interval = plan.id !== "free" && user.billingInterval ? user.billingInterval : null;
  const price = interval === "annual" ? plan.annualMonthlyPrice * 12 : plan.monthlyPrice;

  return (
    <section className="rounded-[24px] border border-line/50 bg-card p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_32px_-16px_rgba(16,24,40,0.16)] sm:p-8">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Current plan</h2>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <p className="text-4xl font-semibold tracking-[-0.04em] text-ink">{plan.name}</p>
            {badge && (
              <span
                className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] ${badge.className}`}
              >
                {badge.label}
              </span>
            )}
          </div>
          <div className="mt-3 space-y-1 text-sm text-muted">
            {interval && (
              <p>
                ${price}/{interval === "annual" ? "year" : "month"} · billed {interval}
              </p>
            )}
            {line && <p>{line}</p>}
            {plan.id === "free" && !line && <p>Upgrade for more exports, storage and Manager.</p>}
            {demo && <p>Demo billing — no payment provider connected, plan changes are free.</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {demo && plan.id !== "free" ? (
            <ManageBillingButton label="Switch to Free" />
          ) : user.polarCustomerId && !demo ? (
            <ManageBillingButton />
          ) : (
            <Link
              href="/pricing"
              className="inline-flex h-11 items-center justify-center rounded-full bg-ink px-6 text-xs font-semibold uppercase tracking-[0.14em] text-white shadow-sm transition hover:-translate-y-px hover:bg-ink/90 hover:shadow-md"
            >
              Upgrade
            </Link>
          )}
          {user.polarCustomerId && plan.id === "free" && (
            <Link
              href="/pricing"
              className="inline-flex h-11 items-center justify-center rounded-full border border-line/60 bg-card px-6 text-xs font-semibold uppercase tracking-[0.14em] text-ink shadow-sm transition hover:bg-card-3"
            >
              See plans
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
