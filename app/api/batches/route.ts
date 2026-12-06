import { NextResponse } from "next/server";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { batchSettingsSchema, HttpError, ownedSong, requireDb, route, videoSpecSchema } from "@/lib/studio/server/common";
import { insertVideos, MAX_BATCH_VIDEOS } from "@/lib/studio/server/batches";

export const GET = route(async () => {
  const db = requireDb();
  const user = await requireUser();
  const batches = await db
    .select({
      id: schema.batches.id,
      name: schema.batches.name,
      songId: schema.batches.songId,
      createdAt: schema.batches.createdAt,
      songTitle: schema.songs.title,
    })
    .from(schema.batches)
    .innerJoin(schema.songs, eq(schema.songs.id, schema.batches.songId))
    .where(eq(schema.batches.userId, user.id))
    .orderBy(desc(schema.batches.createdAt));
  const ids = batches.map((b) => b.id);
  const counts = ids.length
    ? await db
        .select({ batchId: schema.videos.batchId, n: count() })
        .from(schema.videos)
        .where(and(inArray(schema.videos.batchId, ids), eq(schema.videos.userId, user.id)))
        .groupBy(schema.videos.batchId)
    : [];
  const map = new Map(counts.map((c) => [c.batchId, Number(c.n)]));
  return NextResponse.json({ batches: batches.map((b) => ({ ...b, videoCount: map.get(b.id) ?? 0 })) });
});

const createSchema = z.object({
  songId: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  settings: batchSettingsSchema,
  specs: z.array(videoSpecSchema).min(1).max(MAX_BATCH_VIDEOS),
});

export const POST = route(async (req: Request) => {
  requireDb();
  const user = await requireUser();
  const body = createSchema.parse(await req.json());
  const song = await ownedSong(user.id, body.songId);
  if (!song) throw new HttpError(404, "Song not found");
  const db = getDb();
  const [batch] = await db
    .insert(schema.batches)
    .values({ userId: user.id, songId: song.id, name: body.name, settings: body.settings })
    .returning();
  try {
    const videos = await insertVideos(user.id, batch.id, song, body.specs);
    return NextResponse.json({ batch, videos }, { status: 201 });
  } catch (err) {
    // neon-http has no transactions: undo the batch row by hand.
    await db.delete(schema.batches).where(eq(schema.batches.id, batch.id));
    throw err;
  }
});
