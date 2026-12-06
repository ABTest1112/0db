import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { schema } from "@/lib/db";
import {
  assertOwnedUrls,
  blobUrl,
  deleteBlobs,
  notFound,
  ownedBatch,
  ownedSong,
  ownedVideo,
  requireDb,
  route,
  videoSpecSchema,
  type IdParams,
} from "@/lib/studio/server/common";
import { sanitizeSpec } from "@/lib/studio/server/batches";

export const GET = route(async (_req: Request, { params }: IdParams) => {
  requireDb();
  const user = await requireUser();
  const { id } = await params;
  const video = await ownedVideo(user.id, id);
  if (!video) throw notFound();
  const batch = await ownedBatch(user.id, video.batchId);
  const song = batch ? await ownedSong(user.id, batch.songId) : null;
  return NextResponse.json({ video, batch, song });
});

const patchSchema = z.object({
  spec: videoSpecSchema.optional(),
  exportUrl: blobUrl.nullable().optional(),
  kept: z.boolean().optional(),
});

export const PATCH = route(async (req: Request, { params }: IdParams) => {
  const db = requireDb();
  const user = await requireUser();
  const { id } = await params;
  const video = await ownedVideo(user.id, id);
  if (!video) throw notFound();
  const body = patchSchema.parse(await req.json());
  assertOwnedUrls(user.id, body.exportUrl);
  const set: Partial<typeof schema.videos.$inferInsert> = {};
  if (body.spec) {
    const batch = await ownedBatch(user.id, video.batchId);
    const song = batch ? await ownedSong(user.id, batch.songId) : null;
    if (!song) throw notFound();
    set.spec = sanitizeSpec(body.spec, song);
  }
  if (body.kept !== undefined) {
    const base = (set.spec ?? video.spec) as Record<string, unknown>;
    set.spec = { ...base, kept: body.kept };
  }
  if (body.exportUrl !== undefined) {
    set.exportUrl = body.exportUrl;
    set.exportedAt = body.exportUrl ? new Date() : null;
  }
  if (!Object.keys(set).length) return NextResponse.json({ video });
  const [updated] = await db
    .update(schema.videos)
    .set(set)
    .where(and(eq(schema.videos.id, video.id), eq(schema.videos.userId, user.id)))
    .returning();
  // Replacing an export: drop the old file.
  if (body.exportUrl !== undefined && video.exportUrl && video.exportUrl !== body.exportUrl) {
    await deleteBlobs(user.id, [video.exportUrl]);
  }
  return NextResponse.json({ video: updated });
});

export const DELETE = route(async (_req: Request, { params }: IdParams) => {
  const db = requireDb();
  const user = await requireUser();
  const { id } = await params;
  const video = await ownedVideo(user.id, id);
  if (!video) throw notFound();
  await db.delete(schema.videos).where(and(eq(schema.videos.id, video.id), eq(schema.videos.userId, user.id)));
  await deleteBlobs(user.id, [video.exportUrl]);
  return NextResponse.json({ ok: true });
});
