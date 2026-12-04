import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { HttpError, notFound, ownedBatch, ownedSong, requireDb, route, videoSpecSchema, type IdParams } from "@/lib/studio/server/common";
import { insertVideos } from "@/lib/studio/server/batches";

const bodySchema = z.object({ specs: z.array(videoSpecSchema).min(1).max(48) });

// Add freshly generated videos to an existing batch.
export const POST = route(async (req: Request, { params }: IdParams) => {
  requireDb();
  const user = await requireUser();
  const { id } = await params;
  const batch = await ownedBatch(user.id, id);
  if (!batch) throw notFound();
  const song = await ownedSong(user.id, batch.songId);
  if (!song) throw new HttpError(404, "Song not found");
  const { specs } = bodySchema.parse(await req.json());
  const videos = await insertVideos(user.id, batch.id, song, specs);
  return NextResponse.json({ videos }, { status: 201 });
});
