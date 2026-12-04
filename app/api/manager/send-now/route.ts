import { NextResponse } from "next/server";
import { and, eq, isNotNull } from "drizzle-orm";
import { z } from "zod";
import { NotConfiguredError, handle, jsonError } from "@/lib/api";
import { getDb, schema } from "@/lib/db";
import { features } from "@/lib/env";
import { claimPost, createSendingPost, deliverPost, managerUser, ownedAccount } from "@/lib/manager/delivery";
import { needsReconnect } from "@/lib/tiktok/client";

// Downloading the export and uploading it to TikTok can take a while for larger files.
export const maxDuration = 300;

const bodySchema = z
  .object({
    accountId: z.uuid(),
    videoId: z.uuid().optional(),
    postId: z.uuid().optional(),
  })
  .refine((v) => v.videoId || v.postId, "Pick a video to send");

// POST {accountId, videoId} → send a video to the account's TikTok inbox right now.
// POST {accountId, postId} → send an existing scheduled/failed post now.
export const POST = handle(async (request: Request) => {
  const user = await managerUser();
  if (user instanceof Response) return user;
  if (!features.tiktok) throw new NotConfiguredError("TikTok", ["TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET"]);

  const body = bodySchema.parse(await request.json());
  const account = await ownedAccount(user.id, body.accountId);
  if (!account) return jsonError("Account not found", 404);
  if (needsReconnect(account)) return jsonError("Reconnect this TikTok account first.", 409, { reconnect: true });

  const db = getDb();
  let post: { id: string; userId: string; videoId: string } | null;
  if (body.postId) {
    const [owned] = await db
      .select({ id: schema.scheduledPosts.id })
      .from(schema.scheduledPosts)
      .where(
        and(
          eq(schema.scheduledPosts.id, body.postId),
          eq(schema.scheduledPosts.userId, user.id),
          eq(schema.scheduledPosts.accountId, account.id),
        ),
      )
      .limit(1);
    if (!owned) return jsonError("Post not found", 404);
    post = await claimPost(owned.id, ["scheduled", "failed"]);
    if (!post) return jsonError("This post is already on its way to TikTok.", 409);
  } else {
    const [video] = await db
      .select({ id: schema.videos.id })
      .from(schema.videos)
      .where(
        and(
          eq(schema.videos.id, body.videoId!),
          eq(schema.videos.userId, user.id),
          isNotNull(schema.videos.exportUrl),
        ),
      )
      .limit(1);
    if (!video) return jsonError("Export this video in the studio first.", 400);
    post = await createSendingPost(user.id, account.id, video.id);
  }

  const result = await deliverPost(post, account);
  if (!result.ok) return jsonError(result.error, 502, { postId: post.id });
  return NextResponse.json({ ok: true, postId: post.id, username: account.username });
});
