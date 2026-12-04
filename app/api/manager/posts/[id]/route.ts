import { NextResponse } from "next/server";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { z } from "zod";
import { handle, jsonError } from "@/lib/api";
import { getDb, schema } from "@/lib/db";
import { managerUser } from "@/lib/manager/delivery";
import { DATE_KEY_RE, zonedTimeToUtc } from "@/lib/manager/time";
import type { PostStatus } from "@/lib/manager/types";

type Ctx = { params: Promise<{ id: string }> };
const posts = schema.scheduledPosts;
const EDITABLE: PostStatus[] = ["scheduled", "failed"];

async function ownedPost(userId: string, rawId: string) {
  const id = z.uuid().safeParse(rawId);
  if (!id.success) return null;
  const [row] = await getDb()
    .select({
      id: posts.id,
      status: posts.status,
      accountId: posts.accountId,
      postTime: schema.tiktokAccounts.postTime,
      timezone: schema.tiktokAccounts.timezone,
    })
    .from(posts)
    .innerJoin(schema.tiktokAccounts, eq(schema.tiktokAccounts.id, posts.accountId))
    .where(and(eq(posts.id, id.data), eq(posts.userId, userId)))
    .limit(1);
  return row ?? null;
}

const patchSchema = z
  .object({
    date: z.string().regex(DATE_KEY_RE).optional(),
    videoId: z.uuid().optional(),
    status: z.literal("posted").optional(),
  })
  .refine((v) => v.date || v.videoId || v.status, "Nothing to update");

// PATCH: reschedule to another day, swap the video, or mark as posted.
export const PATCH = handle(async (request: Request, { params }: Ctx) => {
  const user = await managerUser();
  if (user instanceof Response) return user;
  const post = await ownedPost(user.id, (await params).id);
  if (!post) return jsonError("Post not found", 404);
  const body = patchSchema.parse(await request.json());
  const db = getDb();

  if (body.status === "posted") {
    if (post.status === "sending") return jsonError("This video is still being sent.", 409);
    await db
      .update(posts)
      .set({ status: "posted", error: null })
      .where(and(eq(posts.id, post.id), eq(posts.userId, user.id)));
    return NextResponse.json({ ok: true });
  }

  if (!EDITABLE.includes(post.status as PostStatus)) {
    return jsonError("Already sent to TikTok. It can only be marked as posted.", 409);
  }

  const update: Partial<typeof posts.$inferInsert> = { status: "scheduled", error: null, publishId: null };
  if (body.date) {
    const at = zonedTimeToUtc(body.date, post.postTime, post.timezone);
    if (at.getTime() <= Date.now()) return jsonError("Pick a day whose post time hasn't passed.", 400);
    update.scheduledFor = at;
  }
  if (body.videoId) {
    const [video] = await db
      .select({ id: schema.videos.id })
      .from(schema.videos)
      .where(
        and(
          eq(schema.videos.id, body.videoId),
          eq(schema.videos.userId, user.id),
          isNotNull(schema.videos.exportUrl),
        ),
      )
      .limit(1);
    if (!video) return jsonError("Export that video first.", 400);
    update.videoId = video.id;
  }

  const [row] = await db
    .update(posts)
    .set(update)
    .where(and(eq(posts.id, post.id), eq(posts.userId, user.id), inArray(posts.status, EDITABLE)))
    .returning({ id: posts.id });
  if (!row) return jsonError("This post changed meanwhile. Refresh and try again.", 409);
  return NextResponse.json({ ok: true });
});

// DELETE: unschedule (only before it's sent).
export const DELETE = handle(async (_request: Request, { params }: Ctx) => {
  const user = await managerUser();
  if (user instanceof Response) return user;
  const post = await ownedPost(user.id, (await params).id);
  if (!post) return jsonError("Post not found", 404);
  const [row] = await getDb()
    .delete(posts)
    .where(and(eq(posts.id, post.id), eq(posts.userId, user.id), inArray(posts.status, EDITABLE)))
    .returning({ id: posts.id });
  if (!row) return jsonError("Already sent to TikTok, so it can't be unscheduled.", 409);
  return NextResponse.json({ ok: true });
});
