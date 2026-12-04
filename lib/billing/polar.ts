import "server-only";
import { env } from "@/lib/env";
import { NotConfiguredError } from "@/lib/api";

const BASE_URL = {
  production: "https://api.polar.sh/v1",
  sandbox: "https://sandbox-api.polar.sh/v1",
} as const;

export class PolarApiError extends Error {
  constructor(
    public status: number,
    public body: unknown,
  ) {
    super(`Polar API request failed with status ${status}`);
  }
}

type Metadata = Record<string, string | number | boolean>;

export type PolarSubscriptionStatus =
  | "incomplete"
  | "incomplete_expired"
  | "trialing"
  | "active"
  | "past_due"
  | "canceled"
  | "unpaid"
  | "paused"
  | "trial_ended";

export type PolarSubscription = {
  id: string;
  status: PolarSubscriptionStatus;
  product_id: string;
  customer_id: string;
  recurring_interval: "day" | "week" | "month" | "year" | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  ends_at: string | null;
  ended_at: string | null;
  trial_end: string | null;
  modified_at: string | null;
  metadata: Metadata;
  customer: { id: string; external_id: string | null; email: string | null };
};

export type PolarCheckout = {
  id: string;
  url: string;
  status: "open" | "expired" | "confirmed" | "succeeded" | "failed";
  customer_id: string | null;
  external_customer_id: string | null;
  customer_email: string | null;
  subscription_id: string | null;
  product_id: string | null;
  metadata: Metadata;
};

async function polarFetch<T>(path: string, init: { method: string; body?: unknown }): Promise<T> {
  if (!env.POLAR_ACCESS_TOKEN) throw new NotConfiguredError("Billing", ["POLAR_ACCESS_TOKEN"]);
  const base = BASE_URL[env.POLAR_SERVER] ?? BASE_URL.production;
  const res = await fetch(`${base}${path}`, {
    method: init.method,
    headers: {
      Authorization: `Bearer ${env.POLAR_ACCESS_TOKEN}`,
      Accept: "application/json",
      ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) throw new PolarApiError(res.status, data);
  return data as T;
}

export async function createCheckout(opts: {
  productId: string;
  customerEmail: string;
  externalCustomerId: string;
  customerId?: string | null;
  successUrl: string;
  returnUrl?: string;
  metadata?: Metadata;
  trialDays?: number;
}): Promise<PolarCheckout> {
  return polarFetch<PolarCheckout>("/checkouts/", {
    method: "POST",
    body: {
      products: [opts.productId],
      // An existing Polar customer takes precedence; otherwise Polar links/creates one by external id.
      ...(opts.customerId
        ? { customer_id: opts.customerId }
        : { external_customer_id: opts.externalCustomerId, customer_email: opts.customerEmail }),
      success_url: opts.successUrl,
      ...(opts.returnUrl ? { return_url: opts.returnUrl } : {}),
      metadata: opts.metadata ?? {},
      ...(opts.trialDays
        ? { allow_trial: true, trial_interval: "day", trial_interval_count: opts.trialDays }
        : { allow_trial: false }),
    },
  });
}

export async function createCustomerPortalSession(
  customer: { customerId: string } | { externalCustomerId: string },
  returnUrl?: string,
): Promise<{ url: string }> {
  const session = await polarFetch<{ customer_portal_url: string }>("/customer-sessions/", {
    method: "POST",
    body: {
      ...("customerId" in customer
        ? { customer_id: customer.customerId }
        : { external_customer_id: customer.externalCustomerId }),
      ...(returnUrl ? { return_url: returnUrl } : {}),
    },
  });
  return { url: session.customer_portal_url };
}

export function getSubscription(id: string): Promise<PolarSubscription> {
  return polarFetch<PolarSubscription>(`/subscriptions/${encodeURIComponent(id)}`, { method: "GET" });
}

// Cancels at the end of the current period; the customer keeps access until then.
export function cancelSubscription(id: string): Promise<PolarSubscription> {
  return polarFetch<PolarSubscription>(`/subscriptions/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: { cancel_at_period_end: true },
  });
}
