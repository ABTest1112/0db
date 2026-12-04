import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import {
  batchSettingsSchema,
  deleteBlobs,
  notFound,
  ownedBatch,
  ownedSong,
  requireDb,
  route,
  type IdParams,
} from "@/lib/studio/server/common";
import { batchVideos } from "@/lib/studio/server/batches";

export const GET = route(async (_req: Request, { params }: IdParams) => {
  requireDb();
  const user = await requireUser();
  const { id } = await params;
  const batch = await ownedBatch(user.id, id);
  if (!batch) throw notFound();
  const song = await ownedSong(user.id, batch.songId);
  const videos = await batchVideos(batch.id);
  return NextResponse.json({ batch, song, videos });
});

const patchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  settings: batchSettingsSchema.optional(),
});

export const PATCH = route(async (req: Request, { params }: IdParams) => {
  requireDb();
  const user = await requireUser();
  const { id } = await params;
  const batch = await ownedBatch(user.id, id);
  if (!batch) throw notFound();
  const body = patchSchema.parse(await req.json());
  const [updated] = await getDb()
    .update(schema.batches)
    .set(body)
    .where(and(eq(schema.batches.id, batch.id), eq(schema.batches.userId, user.id)))
    .returning();
  return NextResponse.json({ batch: updated });
});

export const DELETE = route(async (_req: Request, { params }: IdParams) => {
  requireDb();
  const user = await requireUser();
  const { id } = await params;
  const batch = await ownedBatch(user.id, id);
  if (!batch) throw notFound();
  const videos = await batchVideos(batch.id);
  await getDb()
    .delete(schema.batches)
    .where(and(eq(schema.batches.id, batch.id), eq(schema.batches.userId, user.id)));
  await deleteBlobs(user.id, videos.map((v) => v.exportUrl));
  return NextResponse.json({ ok: true });
});
