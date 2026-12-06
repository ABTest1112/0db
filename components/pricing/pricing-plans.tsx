"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { PLANS, type BillingInterval, type Plan, type PlanId } from "@/lib/plans";
import { useMessages } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/messages";
import { ArrowIcon, CheckIcon } from "@/components/pricing/icons";
import { InfoTip } from "@/components/pricing/info-tip";

type M = Dictionary["pricing"];
type Row = { id: string; label: string; value: ReactNode; tip?: string };
type Group = { title: string; rows: Row[] };

function Check({ label }: { label: string }) {
  return (
    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-ink text-white">
      <CheckIcon className="h-3 w-3" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

function Dash({ label }: { label: string }) {
  return <span aria-label={label}>—</span>;
}

function featureGroups(plan: Plan, m: M): Group[] {
  const yes = <Check label={m.included} />;
  const no = <Dash label={m.notIncluded} />;
  return [
    {
      title: m.groups.creating,
      rows: [
        { id: "exports", label: m.rows.exports, value: plan.exportsPerMonth },
        { id: "transcription", label: m.rows.transcription, value: plan.transcription ? yes : no },
      ],
    },
    {
      title: m.groups.posting,
      rows: [
        { id: "tiktok", label: m.rows.tiktok, value: plan.tiktokAccounts, tip: m.notes.tiktok },
        { id: "manager", label: m.rows.manager, value: plan.manager ? yes : no, tip: m.notes.manager },
      ],
    },
    {
      title: m.groups.storage,
      rows: [
        { id: "storage", label: m.rows.storage, value: fmt(m.gb, { n: plan.storageGb }) },
        { id: "songs", label: m.rows.songs, value: plan.songsStored },
      ],
    },
    {
      title: m.groups.billing,
      rows: [{ id: "cancel", label: m.rows.cancel, value: yes }],
    },
  ];
}

type Notice = { kind: "config" | "error"; message: string };

export function PricingPlans({ currentPlan }: { currentPlan: PlanId | null }) {
  const m = useMessages("pricing");
  const [interval, setBillingInterval] = useState<BillingInterval>("monthly");
  const [pending, setPending] = useState<PlanId | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  async function startCheckout(plan: PlanId) {
    setPending(plan);
    setNotice(null);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, interval }),
      });
      const data: { url?: string; loginUrl?: string; error?: string } = await res.json().catch(() => ({}));

      if (res.status === 401) {
        const loginUrl = data.loginUrl?.startsWith("/") ? data.loginUrl : "/auth/login?redirect=/pricing";
        window.location.assign(loginUrl);
        return;
      }
      if (res.ok && data.url) {
        window.location.assign(data.url);
        return;
      }
      if (res.status === 503) setNotice({ kind: "config", message: m.errors.notConfigured });
      else if (res.status === 502) setNotice({ kind: "error", message: m.errors.checkout });
      else setNotice({ kind: "error", message: m.errors.generic });
    } catch {
      setNotice({ kind: "error", message: m.errors.network });
    }
    setPending(null);
  }

  return (
    <div>
      <div className="mt-10 flex flex-wrap items-center gap-3">
        <div
          role="radiogroup"
          aria-label={m.interval.label}
          className="inline-flex rounded-full border border-line/50 bg-card p-1 shadow-sm"
        >
          {(["monthly", "annual"] as const).map((value) => {
            const active = interval === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setBillingInterval(value)}
                className={`rounded-full px-5 py-2 text-xs font-medium uppercase tracking-[0.12em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20 ${
                  active ? "bg-ink text-white shadow-sm" : "text-muted hover:text-ink"
                }`}
              >
                {m.interval[value]}
              </button>
            );
          })}
        </div>
        <span className="rounded-full border border-line/50 bg-card-3 px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-ink-2">
          {m.trial}
        </span>
      </div>

      {notice && (
        <div
          role="status"
          className={`mt-6 rounded-2xl border px-4 py-3 text-sm ${
            notice.kind === "config"
              ? "border-amber-300/70 bg-amber-50 text-amber-900"
              : "border-red-300/70 bg-red-50 text-red-900"
          }`}
        >
          {notice.message}
        </div>
      )}

      <div className="mt-6 grid gap-4 md:grid-cols-2 md:gap-5">
        {(["artist", "pro"] as const).map((id) => (
          <PlanCard
            key={id}
            plan={PLANS[id]}
            interval={interval}
            isCurrent={currentPlan === id}
            pending={pending === id}
            disabled={pending !== null}
            onSelect={() => startCheckout(id)}
          />
        ))}
      </div>

      <div className="mt-6 space-y-2 px-1 text-xs leading-relaxed text-muted sm:text-[13px]">
        <p>
          <span className="font-medium text-ink-2">{m.rows.tiktok}:</span> {m.notes.tiktok}
        </p>
        <p>
          <span className="font-medium text-ink-2">{m.rows.manager}:</span> {m.notes.manager}
        </p>
        <p>{m.freeNote}</p>
      </div>

      <section className="mt-10 flex flex-col gap-6 rounded-[24px] border border-line/50 bg-card p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_32px_-16px_rgba(16,24,40,0.16)] sm:p-8 md:flex-row md:items-center md:justify-between">
        <div className="max-w-xl">
          <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">{m.enterprise.title}</h2>
          <p className="mt-3 text-lg font-medium leading-snug tracking-[-0.01em] text-ink sm:text-xl">{m.enterprise.body}</p>
        </div>
        <Link
          href="/contact"
          className="group inline-flex h-11 shrink-0 items-center justify-center gap-2 self-start rounded-full border border-line/60 bg-card px-6 text-xs font-semibold uppercase tracking-[0.14em] text-ink shadow-sm transition hover:border-ink hover:bg-ink hover:text-white md:self-auto"
        >
          {m.enterprise.cta}
          <ArrowIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" />
        </Link>
      </section>

      <p className="mt-10 text-center text-xs text-muted">{m.secure}</p>
    </div>
  );
}

function PlanCard({
  plan,
  interval,
  isCurrent,
  pending,
  disabled,
  onSelect,
}: {
  plan: Plan;
  interval: BillingInterval;
  isCurrent: boolean;
  pending: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  const m = useMessages("pricing");
  const annual = interval === "annual";
  const price = annual ? plan.annualMonthlyPrice : plan.monthlyPrice;
  const name = m.plans[plan.id];

  return (
    <article
      className={`relative flex flex-col rounded-[24px] border bg-card p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_32px_-16px_rgba(16,24,40,0.16)] transition-shadow hover:shadow-[0_1px_2px_rgba(16,24,40,0.06),0_20px_40px_-18px_rgba(16,24,40,0.24)] sm:p-8 ${
        plan.popular ? "border-line-strong/50" : "border-line/50"
      }`}
    >
      <header className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-ink">{name}</h2>
        {plan.popular && (
          <span className="rounded-full bg-ink px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white">
            {m.popular}
          </span>
        )}
      </header>

      <div className="mt-6 flex items-baseline gap-1">
        <span dir="ltr" className="text-5xl font-semibold tracking-[-0.045em] text-ink tabular-nums sm:text-6xl">
          ${price}
        </span>
        <span className="text-base font-medium text-muted">{m.perMonth}</span>
      </div>
      <p className="mt-1 h-5 text-sm text-muted" aria-live="polite">
        {annual ? fmt(m.billedYearly, { price: `$${plan.annualMonthlyPrice * 12}` }) : ""}
      </p>

      <button
        type="button"
        onClick={onSelect}
        disabled={isCurrent || disabled}
        aria-busy={pending}
        className={`mt-6 inline-flex h-12 w-full items-center justify-center rounded-full text-xs font-semibold uppercase tracking-[0.14em] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/30 focus-visible:ring-offset-2 ${
          isCurrent
            ? "cursor-default border border-line/60 bg-card-2 text-muted"
            : "bg-ink text-white shadow-sm hover:-translate-y-px hover:bg-ink/90 hover:shadow-md active:translate-y-0 disabled:cursor-wait disabled:opacity-70 disabled:hover:translate-y-0"
        }`}
      >
        {isCurrent ? m.current : pending ? m.redirecting : fmt(m.get, { plan: name })}
      </button>

      <div className="mt-8 space-y-6">
        {featureGroups(plan, m).map((group) => (
          <div key={group.title}>
            <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-placeholder">{group.title}</h3>
            <ul className="mt-2 divide-y divide-line/25 border-t border-line/25">
              {group.rows.map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                  <span className="inline-flex items-center gap-1.5 text-ink-2">
                    {row.label}
                    {row.tip && <InfoTip label={fmt(m.about, { label: row.label })} text={row.tip} />}
                  </span>
                  <span className="font-medium text-ink tabular-nums">{row.value}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </article>
  );
}
