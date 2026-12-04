import "server-only";
import { env } from "@/lib/env";
import type { BillingInterval, PlanId } from "@/lib/plans";

export type PaidPlanId = Exclude<PlanId, "free">;

const PRODUCT_ENV = {
  artist: { monthly: "POLAR_PRODUCT_ARTIST_MONTHLY", annual: "POLAR_PRODUCT_ARTIST_ANNUAL" },
  pro: { monthly: "POLAR_PRODUCT_PRO_MONTHLY", annual: "POLAR_PRODUCT_PRO_ANNUAL" },
} as const satisfies Record<PaidPlanId, Record<BillingInterval, keyof typeof env>>;

export function productEnvVar(plan: PaidPlanId, interval: BillingInterval) {
  return PRODUCT_ENV[plan][interval];
}

export function getProductId(plan: PaidPlanId, interval: BillingInterval): string | undefined {
  return env[PRODUCT_ENV[plan][interval]] || undefined;
}

export function lookupProduct(
  productId: string | null | undefined,
): { plan: PaidPlanId; interval: BillingInterval } | null {
  if (!productId) return null;
  for (const plan of Object.keys(PRODUCT_ENV) as PaidPlanId[]) {
    for (const interval of Object.keys(PRODUCT_ENV[plan]) as BillingInterval[]) {
      if (getProductId(plan, interval) === productId) return { plan, interval };
    }
  }
  return null;
}
