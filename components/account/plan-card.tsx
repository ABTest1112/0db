import Link from "next/link";
import type { User } from "@/lib/db/schema";
import { getPlan } from "@/lib/plans";
import { fmt } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/messages";
import { getLocale, getMessages } from "@/lib/i18n/server";
import { ManageBillingButton } from "@/components/account/manage-billing-button";

type M = Dictionary["account"]["plan"];
type Status = keyof M["badges"];

const BADGE_CLASS: Record<Status, string> = {
  trialing: "border-sky-200 bg-sky-50 text-sky-800",
  active: "border-emerald-200 bg-emerald-50 text-emerald-800",
  canceled: "border-line/60 bg-card-2 text-ink-2",
  past_due: "border-amber-200 bg-amber-50 text-amber-900",
  incomplete: "border-amber-200 bg-amber-50 text-amber-900",
};

const isStatus = (s: string | null): s is Status => !!s && s in BADGE_CLASS;

function periodLine(user: User, m: M, format: (d: Date) => string): string | null {
  const date = user.currentPeriodEnd ? format(user.currentPeriodEnd) : null;
  const paid = user.plan !== "free";
  switch (user.subscriptionStatus) {
    case "trialing":
      return date ? fmt(m.trialEnds, { date }) : m.freeTrial;
    case "active":
      return date ? fmt(m.renews, { date }) : null;
    case "past_due":
      return m.pastDue;
    case "canceled":
      if (!date) return paid ? m.wontRenew : null;
      return fmt(paid ? m.accessUntil : m.ended, { date });
    case "incomplete":
      return m.incomplete;
    default:
      return null;
  }
}

export async function PlanCard({ user, demo = false }: { user: User; demo?: boolean }) {
  const [account, pricing, locale] = await Promise.all([getMessages("account"), getMessages("pricing"), getLocale()]);
  const m = account.plan;
  const dateFmt = new Intl.DateTimeFormat(locale === "he" ? "he-IL" : "en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  const plan = getPlan(user.plan);
  const status = isStatus(user.subscriptionStatus) ? user.subscriptionStatus : null;
  const line = periodLine(user, m, (d) => dateFmt.format(d));
  const interval = plan.id !== "free" && (user.billingInterval === "monthly" || user.billingInterval === "annual") ? user.billingInterval : null;
  const price = interval === "annual" ? plan.annualMonthlyPrice * 12 : plan.monthlyPrice;

  return (
    <section className="rounded-[24px] border border-line/50 bg-card p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_32px_-16px_rgba(16,24,40,0.16)] sm:p-8">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{m.current}</h2>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <p className="text-4xl font-semibold tracking-[-0.04em] text-ink">{pricing.plans[plan.id]}</p>
            {status && (
              <span
                className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] ${BADGE_CLASS[status]}`}
              >
                {m.badges[status]}
              </span>
            )}
          </div>
          <div className="mt-3 space-y-1 text-sm text-muted">
            {interval && <p>{fmt(m.price[interval], { price: `$${price}` })}</p>}
            {line && <p>{line}</p>}
            {plan.id === "free" && !line && <p>{m.freeLine}</p>}
            {demo && <p>{m.demo}</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {demo && plan.id !== "free" ? (
            <ManageBillingButton label={m.switchFree} />
          ) : user.polarCustomerId && !demo ? (
            <ManageBillingButton label={m.manage} />
          ) : (
            <Link
              href="/pricing"
              className="inline-flex h-11 items-center justify-center rounded-full bg-ink px-6 text-xs font-semibold uppercase tracking-[0.14em] text-white shadow-sm transition hover:-translate-y-px hover:bg-ink/90 hover:shadow-md"
            >
              {m.upgrade}
            </Link>
          )}
          {user.polarCustomerId && plan.id === "free" && (
            <Link
              href="/pricing"
              className="inline-flex h-11 items-center justify-center rounded-full border border-line/60 bg-card px-6 text-xs font-semibold uppercase tracking-[0.14em] text-ink shadow-sm transition hover:bg-card-3"
            >
              {m.seePlans}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
