import "server-only";
import { and, count, eq, gte } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getPlan } from "@/lib/plans";
import type { User } from "@/lib/db/schema";

function startOfMonth() {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

export async function getExportUsage(user: User) {
  const plan = getPlan(user.plan);
  const [row] = await getDb()
    .select({ n: count() })
    .from(schema.exportsLog)
    .where(and(eq(schema.exportsLog.userId, user.id), gte(schema.exportsLog.createdAt, startOfMonth())));
  const used = Number(row?.n ?? 0);
  return { used, limit: plan.exportsPerMonth, remaining: Math.max(0, plan.exportsPerMonth - used) };
}

export async function getLimits(user: User) {
  const plan = getPlan(user.plan);
  const db = getDb();
  const [songs] = await db.select({ n: count() }).from(schema.songs).where(eq(schema.songs.userId, user.id));
  const [accounts] = await db
    .select({ n: count() })
    .from(schema.tiktokAccounts)
    .where(eq(schema.tiktokAccounts.userId, user.id));
  return {
    plan,
    exports: await getExportUsage(user),
    songs: { used: Number(songs?.n ?? 0), limit: plan.songsStored },
    tiktokAccounts: { used: Number(accounts?.n ?? 0), limit: plan.tiktokAccounts },
  };
}
