import { eq } from "drizzle-orm";
import { env, features } from "@/lib/env";
import { getDb, schema } from "@/lib/db";
import { handle, jsonError, NotConfiguredError } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { createCustomerPortalSession, PolarApiError } from "@/lib/billing/polar";

export const POST = handle(async () => {
  if (features.demoBilling) {
    const user = await requireUser();
    await getDb()
      .update(schema.users)
      .set({ plan: "free", billingInterval: null, subscriptionStatus: null, currentPeriodEnd: null })
      .where(eq(schema.users.id, user.id));
    return Response.json({ url: "/account" });
  }
  if (!features.billing) throw new NotConfiguredError("Billing", ["POLAR_ACCESS_TOKEN"]);
  const user = await requireUser();

  try {
    const { url } = await createCustomerPortalSession(
      user.polarCustomerId ? { customerId: user.polarCustomerId } : { externalCustomerId: user.id },
      `${env.APP_URL}/account`,
    );
    return Response.json({ url });
  } catch (err) {
    if (err instanceof PolarApiError) {
      if (err.status === 404 || err.status === 422) {
        return jsonError("No billing account yet. Pick a plan to get started.", 404, {
          upgradeUrl: "/pricing",
        });
      }
      console.error("Polar portal session failed", err.status, err.body);
      return jsonError("Couldn't open billing. Please try again in a moment.", 502);
    }
    throw err;
  }
});
