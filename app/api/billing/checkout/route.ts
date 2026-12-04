import { z } from "zod";
import { eq } from "drizzle-orm";
import { env, features } from "@/lib/env";
import { getDb, schema } from "@/lib/db";
import { handle, jsonError, NotConfiguredError } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth/session";
import { TRIAL_DAYS } from "@/lib/plans";
import { createCheckout, createCustomerPortalSession, PolarApiError } from "@/lib/billing/polar";
import { getProductId, productEnvVar } from "@/lib/billing/products";

const Body = z.object({
  plan: z.enum(["artist", "pro"]),
  interval: z.enum(["monthly", "annual"]),
});

const ACTIVE_STATUSES = new Set(["trialing", "active", "past_due", "canceled"]);

export const POST = handle(async (request: Request) => {
  const { plan, interval } = Body.parse(await request.json().catch(() => ({})));

  if (features.demoBilling) {
    const user = await getCurrentUser();
    if (!user) return jsonError("Sign in required", 401, { loginUrl: "/auth/login?redirect=/pricing" });
    await getDb()
      .update(schema.users)
      .set({
        plan,
        billingInterval: interval,
        subscriptionStatus: "active",
        currentPeriodEnd: new Date(Date.now() + (interval === "annual" ? 365 : 30) * 86_400_000),
      })
      .where(eq(schema.users.id, user.id));
    return Response.json({ url: "/account?checkout=success&demo=1" });
  }

  const productId = getProductId(plan, interval);
  if (!env.POLAR_ACCESS_TOKEN || !productId) {
    const missing = [
      ...(!env.POLAR_ACCESS_TOKEN ? ["POLAR_ACCESS_TOKEN"] : []),
      ...(!productId ? [productEnvVar(plan, interval)] : []),
    ];
    throw new NotConfiguredError("Billing", missing);
  }

  const user = await getCurrentUser();
  if (!user) {
    return jsonError("Sign in required", 401, { loginUrl: "/auth/login?redirect=/pricing" });
  }

  try {
    // Users with a live paid subscription switch plans in the portal instead of stacking a second one.
    if (user.plan !== "free" && user.polarSubscriptionId && ACTIVE_STATUSES.has(user.subscriptionStatus ?? "")) {
      const portal = await createCustomerPortalSession(
        user.polarCustomerId ? { customerId: user.polarCustomerId } : { externalCustomerId: user.id },
        `${env.APP_URL}/account`,
      );
      return Response.json({ url: portal.url, portal: true });
    }

    const checkout = await createCheckout({
      productId,
      customerEmail: user.email,
      externalCustomerId: user.id,
      customerId: user.polarCustomerId,
      successUrl: `${env.APP_URL}/account?checkout=success`,
      returnUrl: `${env.APP_URL}/pricing`,
      metadata: { userId: user.id, plan, interval },
      trialDays: user.polarSubscriptionId ? undefined : TRIAL_DAYS,
    });
    return Response.json({ url: checkout.url });
  } catch (err) {
    if (err instanceof PolarApiError) {
      console.error("Polar checkout failed", err.status, err.body);
      return jsonError("Couldn't start checkout. Please try again in a moment.", 502);
    }
    throw err;
  }
});
