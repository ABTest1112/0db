import "server-only";
import { and, asc, eq, lt } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { TikTokAccount } from "@/lib/db/schema";
import { getPlan } from "@/lib/plans";
import { claimPost, deliverPost, failStaleSending, pollInFlight } from "./delivery";

// TikTok allows 6 upload inits/min per token and 5 unposted inbox drafts per 24h,
// so catching up on overdue posts is capped per account per run.
const MAX_SENDS_PER_ACCOUNT_PER_RUN = 3;

/**
 * Due window. The Vercel Hobby cron runs once a day (12:00 UTC, see vercel.json), so each run sends
 * everything scheduled for the current UTC day plus anything overdue. On Vercel Pro you can switch the
 * cron to hourly ("0 * * * *") and set MANAGER_CRON_HOURLY=true to send each post within the hour.
 */
function dueCutoff(now: Date) {
  if (process.env.MANAGER_CRON_HOURLY === "true") return new Date(now.getTime() + 60 * 60_000);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

export async function runManagerCron(opts: { startedAt: number; budgetMs: number }) {
  const db = getDb();
  const now = new Date();
  // Stop starting new uploads with ~60s of budget left so an in-progress upload can finish.
  const sendDeadline = opts.startedAt + opts.budgetMs - 60_000;
  const pollDeadline = opts.startedAt + opts.budgetMs - 10_000;

  const stale = await failStaleSending();

  const due = await db
    .select({
      post: schema.scheduledPosts,
      account: schema.tiktokAccounts,
      plan: schema.users.plan,
    })
    .from(schema.scheduledPosts)
    .innerJoin(schema.tiktokAccounts, eq(schema.tiktokAccounts.id, schema.scheduledPosts.accountId))
    .innerJoin(schema.users, eq(schema.users.id, schema.scheduledPosts.userId))
    .where(
      and(
        eq(schema.scheduledPosts.status, "scheduled"),
        lt(schema.scheduledPosts.scheduledFor, dueCutoff(now)),
        eq(schema.tiktokAccounts.active, true),
      ),
    )
    .orderBy(asc(schema.scheduledPosts.scheduledFor))
    .limit(500);

  const perAccount = new Map<string, number>();
  const accounts = new Map<string, TikTokAccount>();
  let sent = 0;
  let failed = 0;
  let skipped = 0;
  for (const row of due) {
    if (Date.now() > sendDeadline) {
      skipped++;
      continue;
    }
    if (!getPlan(row.plan).manager) {
      skipped++;
      continue;
    }
    const n = perAccount.get(row.account.id) ?? 0;
    if (n >= MAX_SENDS_PER_ACCOUNT_PER_RUN) {
      skipped++;
      continue;
    }
    perAccount.set(row.account.id, n + 1);
    // Reuse one object per account so a token refreshed for one post is reused for the next.
    const account = accounts.get(row.account.id) ?? row.account;
    accounts.set(account.id, account);
    try {
      const claimed = await claimPost(row.post.id, ["scheduled"]);
      if (!claimed) continue;
      const result = await deliverPost(claimed, account);
      if (result.ok) sent++;
      else failed++;
    } catch (err) {
      failed++;
      console.error("[cron/manager] post failed", row.post.id, err);
    }
  }

  const poll = await pollInFlight({ limit: 200, deadline: pollDeadline });
  return { due: due.length, sent, failed, skipped, staleFailed: stale, poll };
}
