import { NextResponse } from "next/server";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { schema } from "@/lib/db";
import { getExportUsage } from "@/lib/usage";
import { getPlan } from "@/lib/plans";
import { HttpError, notFound, ownedVideo, requireDb, route } from "@/lib/studio/server/common";

const KEEP_DAYS = 7;

// Usage + the exports from the last 7 days ("Exports stay for 7 days").
export const GET = route(async () => {
  const db = requireDb();
  const user = await requireUser();
  const since = new Date(Date.now() - KEEP_DAYS * 86_400_000);
  const rows = await db
    .select({
      id: schema.exportsLog.id,
      videoId: schema.exportsLog.videoId,
      createdAt: schema.exportsLog.createdAt,
      batchId: schema.videos.batchId,
      exportUrl: schema.videos.exportUrl,
      specTitle: sql<string | null>`${schema.videos.spec}->>'title'`,
      batchName: schema.batches.name,
    })
    .from(schema.exportsLog)
    .leftJoin(schema.videos, and(eq(schema.videos.id, schema.exportsLog.videoId), eq(schema.videos.userId, user.id)))
    .leftJoin(schema.batches, eq(schema.batches.id, schema.videos.batchId))
    .where(and(eq(schema.exportsLog.userId, user.id), gte(schema.exportsLog.createdAt, since)))
    .orderBy(desc(schema.exportsLog.createdAt))
    .limit(200);
  const exports = rows.map((r) => ({
    id: r.id,
    videoId: r.videoId,
    batchId: r.batchId ?? null,
    title: r.specTitle || r.batchName || null,
    exportUrl: r.exportUrl ?? null,
    createdAt: r.createdAt.toISOString(),
    expiresAt: new Date(r.createdAt.getTime() + KEEP_DAYS * 86_400_000).toISOString(),
  }));
  return NextResponse.json({ usage: await getExportUsage(user), plan: getPlan(user.plan).id, exports });
});

const bodySchema = z.object({ videoId: z.string().uuid().optional(), check: z.boolean().optional() });

// `check: true` only answers "may I export?"; without it one export is counted against the monthly quota.
export const POST = route(async (req: Request) => {
  const db = requireDb();
  const user = await requireUser();
  const { videoId, check } = bodySchema.parse(await req.json().catch(() => ({})));
  const plan = getPlan(user.plan);
  if (plan.exportsPerMonth <= 0) {
    throw new HttpError(403, "Exports are locked on the free plan.", { locked: true, upgrade: true });
  }
  if (videoId && !(await ownedVideo(user.id, videoId))) throw notFound();
  const usage = await getExportUsage(user);
  if (usage.remaining <= 0) {
    throw new HttpError(402, `You've used all ${usage.limit} exports on the ${plan.name} plan this month.`, {
      upgrade: true,
      ...usage,
    });
  }
  if (check) return NextResponse.json({ ...usage, userId: user.id });
  await db.insert(schema.exportsLog).values({ userId: user.id, videoId: videoId ?? null });
  return NextResponse.json({ used: usage.used + 1, limit: usage.limit, remaining: usage.remaining - 1, userId: user.id });
});
