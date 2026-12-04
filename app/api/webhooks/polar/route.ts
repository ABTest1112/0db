import { eq, sql } from "drizzle-orm";
import { env, features } from "@/lib/env";
import { jsonError } from "@/lib/api";
import { getDb, schema } from "@/lib/db";
import type { User } from "@/lib/db/schema";
import type { BillingInterval } from "@/lib/plans";
import {
  getSubscription,
  type PolarCheckout,
  type PolarSubscription,
} from "@/lib/billing/polar";
import { lookupProduct, type PaidPlanId } from "@/lib/billing/products";
import { verifyWebhook, WebhookVerificationError } from "@/lib/billing/webhook";

type PolarEvent = { type: string; data: Record<string, unknown> };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SUBSCRIPTION_EVENTS = new Set([
  "subscription.created",
  "subscription.updated",
  "subscription.active",
  "subscription.canceled",
  "subscription.uncanceled",
  "subscription.revoked",
  "subscription.past_due",
]);
const GRANTING_STATUSES = new Set(["trialing", "active", "past_due"]);
const ENDED_STATUSES = new Set(["canceled", "unpaid", "incomplete_expired", "paused", "trial_ended"]);

export async function POST(request: Request) {
  const secret = env.POLAR_WEBHOOK_SECRET;
  if (!secret) return jsonError("POLAR_WEBHOOK_SECRET is not set", 503);

  const body = await request.text();
  try {
    verifyWebhook(body, request.headers, secret);
  } catch (err) {
    if (err instanceof WebhookVerificationError) return jsonError("Invalid signature", 403);
    throw err;
  }

  let event: PolarEvent;
  try {
    event = JSON.parse(body) as PolarEvent;
  } catch {
    return jsonError("Invalid payload", 400);
  }
  if (!event?.type || !event.data) return jsonError("Invalid payload", 400);

  // Without a database there's nothing to update; a non-2xx makes Polar retry later.
  if (!features.db) return jsonError("DATABASE_URL is not set", 503);

  try {
    await processEvent(event);
  } catch (err) {
    console.error(`Polar webhook ${event.type} failed`, err);
    return jsonError("Webhook processing failed", 500);
  }
  return new Response(null, { status: 202 });
}

async function processEvent(event: PolarEvent) {
  if (SUBSCRIPTION_EVENTS.has(event.type)) {
    const sub = await latest(event.data as unknown as PolarSubscription);
    await syncSubscription(sub, event.type === "subscription.revoked");
    return;
  }

  if (event.type === "checkout.updated") {
    const checkout = event.data as unknown as PolarCheckout;
    if (checkout.status !== "succeeded") return;
    const user = await findUser({
      externalId: checkout.external_customer_id,
      userId: checkout.metadata?.userId,
      customerId: checkout.customer_id,
      email: checkout.customer_email,
    });
    if (user && checkout.customer_id && user.polarCustomerId !== checkout.customer_id) {
      await updateUser(user.id, { polarCustomerId: checkout.customer_id });
    }
    if (checkout.subscription_id && features.billing) {
      await syncSubscription(await getSubscription(checkout.subscription_id), false);
    }
    return;
  }

  if (event.type === "order.paid") {
    const subscriptionId = event.data.subscription_id;
    if (typeof subscriptionId === "string" && features.billing) {
      await syncSubscription(await getSubscription(subscriptionId), false);
    }
  }
}

// Re-read the subscription so out-of-order or replayed deliveries always converge on current state.
async function latest(sub: PolarSubscription): Promise<PolarSubscription> {
  if (!features.billing || !sub?.id) return sub;
  try {
    return await getSubscription(sub.id);
  } catch (err) {
    console.warn("Polar: falling back to webhook payload for subscription", sub.id, err);
    return sub;
  }
}

async function syncSubscription(sub: PolarSubscription, revoked: boolean) {
  const user = await findUser({
    externalId: sub.customer?.external_id,
    userId: sub.metadata?.userId,
    subscriptionId: sub.id,
    customerId: sub.customer_id,
    email: sub.customer?.email,
  });
  if (!user) {
    console.warn("Polar: no user matches subscription", sub.id);
    return;
  }

  const product = lookupProduct(sub.product_id);
  const plan = product?.plan ?? asPaidPlan(sub.metadata?.plan);
  const interval: BillingInterval | null =
    product?.interval ??
    (sub.recurring_interval === "year" ? "annual" : sub.recurring_interval === "month" ? "monthly" : null);
  const supersededByAnother =
    Boolean(user.polarSubscriptionId) && user.polarSubscriptionId !== sub.id && user.plan !== "free";

  const ended = revoked || ENDED_STATUSES.has(sub.status) || Boolean(sub.ended_at);
  if (ended) {
    // An old subscription ending must not downgrade a user who already moved to a newer one.
    if (supersededByAnother) return;
    await updateUser(user.id, {
      plan: "free",
      billingInterval: interval ?? user.billingInterval,
      polarCustomerId: sub.customer_id,
      polarSubscriptionId: sub.id,
      subscriptionStatus: "canceled",
      currentPeriodEnd: toDate(sub.ended_at ?? sub.ends_at ?? sub.current_period_end),
    });
    return;
  }

  if (!GRANTING_STATUSES.has(sub.status)) {
    // e.g. "incomplete": first payment still processing, so link ids without granting access.
    if (supersededByAnother) return;
    await updateUser(user.id, {
      polarCustomerId: sub.customer_id,
      polarSubscriptionId: sub.id,
      subscriptionStatus: sub.status,
    });
    return;
  }

  if (!plan) {
    console.error("Polar: subscription product doesn't match any POLAR_PRODUCT_* env var", sub.product_id);
    return;
  }

  await updateUser(user.id, {
    plan,
    billingInterval: interval,
    polarCustomerId: sub.customer_id,
    polarSubscriptionId: sub.id,
    subscriptionStatus: sub.cancel_at_period_end ? "canceled" : sub.status,
    currentPeriodEnd: toDate(
      sub.cancel_at_period_end ? (sub.ends_at ?? sub.current_period_end) : sub.current_period_end,
    ),
  });
}

async function findUser(hints: {
  externalId?: unknown;
  userId?: unknown;
  subscriptionId?: string | null;
  customerId?: string | null;
  email?: string | null;
}): Promise<User | null> {
  const db = getDb();
  const users = schema.users;

  for (const id of [hints.externalId, hints.userId]) {
    if (typeof id === "string" && UUID_RE.test(id)) {
      const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1);
      if (row) return row;
    }
  }
  if (hints.subscriptionId) {
    const [row] = await db.select().from(users).where(eq(users.polarSubscriptionId, hints.subscriptionId)).limit(1);
    if (row) return row;
  }
  if (hints.customerId) {
    const [row] = await db.select().from(users).where(eq(users.polarCustomerId, hints.customerId)).limit(1);
    if (row) return row;
  }
  if (hints.email) {
    const [row] = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${hints.email.toLowerCase()}`)
      .limit(1);
    if (row) return row;
  }
  return null;
}

function updateUser(id: string, values: Partial<typeof schema.users.$inferInsert>) {
  return getDb().update(schema.users).set(values).where(eq(schema.users.id, id));
}

function asPaidPlan(value: unknown): PaidPlanId | null {
  return value === "artist" || value === "pro" ? value : null;
}

function toDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}
