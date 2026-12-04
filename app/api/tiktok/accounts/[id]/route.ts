import { NextResponse } from "next/server";
import { and, eq, gte } from "drizzle-orm";
import { z } from "zod";
import { handle, jsonError } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { features } from "@/lib/env";
import { managerUser, ownedAccount } from "@/lib/manager/delivery";
import { POST_TIME_RE, dateKeyInTz, isValidTimeZone, zonedTimeToUtc } from "@/lib/manager/time";
import { getAccessToken } from "@/lib/tiktok/client";
import { revokeToken } from "@/lib/tiktok/oauth";

type Ctx = { params: Promise<{ id: string }> };

const patchSchema = z
  .object({
    postTime: z.string().regex(POST_TIME_RE).optional(),
    timezone: z.string().refine(isValidTimeZone, "Unknown timezone").optional(),
    active: z.boolean().optional(),
  })
  .refine((v) => v.postTime !== undefined || v.timezone !== undefined || v.active !== undefined, "Nothing to update");

export const PATCH = handle(async (request: Request, { params }: Ctx) => {
  const user = await managerUser();
  if (user instanceof Response) return user;
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return jsonError("Account not found", 404);
  const account = await ownedAccount(user.id, id.data);
  if (!account) return jsonError("Account not found", 404);

  const body = patchSchema.parse(await request.json());
  const db = getDb();
  await db
    .update(schema.tiktokAccounts)
    .set(body)
    .where(and(eq(schema.tiktokAccounts.id, account.id), eq(schema.tiktokAccounts.userId, user.id)));

  // Keep upcoming posts on the same local day, at the new time / timezone.
  const newTime = body.postTime ?? account.postTime;
  const newTz = body.timezone ?? account.timezone;
  let moved = 0;
  if (newTime !== account.postTime || newTz !== account.timezone) {
    const now = new Date();
    const upcoming = await db
      .select({ id: schema.scheduledPosts.id, scheduledFor: schema.scheduledPosts.scheduledFor })
      .from(schema.scheduledPosts)
      .where(
        and(
          eq(schema.scheduledPosts.accountId, account.id),
          eq(schema.scheduledPosts.userId, user.id),
          eq(schema.scheduledPosts.status, "scheduled"),
          gte(schema.scheduledPosts.scheduledFor, now),
        ),
      );
    for (const p of upcoming) {
      const day = dateKeyInTz(p.scheduledFor, account.timezone);
      await db
        .update(schema.scheduledPosts)
        .set({ scheduledFor: zonedTimeToUtc(day, newTime, newTz) })
        .where(and(eq(schema.scheduledPosts.id, p.id), eq(schema.scheduledPosts.status, "scheduled")));
      moved++;
    }
  }
  return NextResponse.json({ ok: true, moved });
});

export const DELETE = handle(async (_request: Request, { params }: Ctx) => {
  // No plan gate: users who downgraded must still be able to disconnect.
  if (!features.db) return jsonError("Database is not configured. Set DATABASE_URL.", 503, { notConfigured: true });
  const user = await requireUser();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return jsonError("Account not found", 404);
  const account = await ownedAccount(user.id, id.data);
  if (!account) return jsonError("Account not found", 404);

  let revoked = false;
  if (features.tiktok) {
    try {
      revoked = await revokeToken(await getAccessToken(account));
    } catch {
      // Expired/invalid tokens can't be revoked; disconnecting locally is still correct.
    }
  }
  await getDb()
    .delete(schema.tiktokAccounts)
    .where(and(eq(schema.tiktokAccounts.id, account.id), eq(schema.tiktokAccounts.userId, user.id)));
  return NextResponse.json({ ok: true, revoked });
});
