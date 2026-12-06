import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { HttpError, notFound, ownedBatch, ownedSong, requireDb, route, videoSpecSchema, type IdParams } from "@/lib/studio/server/common";
import { insertVideos, MAX_BATCH_VIDEOS, replaceBatchVideos, updateVideoSpecs } from "@/lib/studio/server/batches";

const bodySchema = z.object({ specs: z.array(videoSpecSchema).min(1).max(MAX_BATCH_VIDEOS) });
const patchSchema = z.object({
  updates: z.array(z.object({ id: z.string().uuid(), spec: videoSpecSchema })).min(1).max(48),
});

async function ownedContext(id: string) {
  requireDb();
  const user = await requireUser();
  const batch = await ownedBatch(user.id, id);
  if (!batch) throw notFound();
  const song = await ownedSong(user.id, batch.songId);
  if (!song) throw new HttpError(404, "Song not found");
  return { user, batch, song };
}

// Add freshly generated videos to an existing batch.
export const POST = route(async (req: Request, { params }: IdParams) => {
  const { user, batch, song } = await ownedContext((await params).id);
  const { specs } = bodySchema.parse(await req.json());
  const videos = await insertVideos(user.id, batch.id, song, specs);
  return NextResponse.json({ videos }, { status: 201 });
});

// Regenerate: replace every version. Versions that already have an export file are kept.
export const PUT = route(async (req: Request, { params }: IdParams) => {
  const { user, batch, song } = await ownedContext((await params).id);
  const { specs } = bodySchema.parse(await req.json());
  const videos = await replaceBatchVideos(user.id, batch.id, song, specs);
  return NextResponse.json({ videos });
});

// Bulk spec updates (lyric fixes land on every version at once).
export const PATCH = route(async (req: Request, { params }: IdParams) => {
  const { user, batch, song } = await ownedContext((await params).id);
  const { updates } = patchSchema.parse(await req.json());
  const videos = await updateVideoSpecs(user.id, batch.id, song, updates);
  return NextResponse.json({ videos });
});
