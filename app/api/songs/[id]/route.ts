import { NextResponse } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { schema } from "@/lib/db";
import { deleteBlobs, lyricsSchema, notFound, ownedSong, requireDb, route, type IdParams } from "@/lib/studio/server/common";

export const GET = route(async (_req: Request, { params }: IdParams) => {
  const db = requireDb();
  const user = await requireUser();
  const { id } = await params;
  const song = await ownedSong(user.id, id);
  if (!song) throw notFound();
  const batches = await db
    .select()
    .from(schema.batches)
    .where(and(eq(schema.batches.songId, song.id), eq(schema.batches.userId, user.id)))
    .orderBy(desc(schema.batches.createdAt));
  return NextResponse.json({ song, batches });
});

const patchSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  lyrics: lyricsSchema.optional(),
  lyricsLanguage: z.string().max(40).nullable().optional(),
});

export const PATCH = route(async (req: Request, { params }: IdParams) => {
  const db = requireDb();
  const user = await requireUser();
  const { id } = await params;
  const song = await ownedSong(user.id, id);
  if (!song) throw notFound();
  const body = patchSchema.parse(await req.json());
  const [updated] = await db
    .update(schema.songs)
    .set(body)
    .where(and(eq(schema.songs.id, song.id), eq(schema.songs.userId, user.id)))
    .returning();
  return NextResponse.json({ song: updated });
});

export const DELETE = route(async (_req: Request, { params }: IdParams) => {
  const db = requireDb();
  const user = await requireUser();
  const { id } = await params;
  const song = await ownedSong(user.id, id);
  if (!song) throw notFound();
  const batchIds = (
    await db
      .select({ id: schema.batches.id })
      .from(schema.batches)
      .where(and(eq(schema.batches.songId, song.id), eq(schema.batches.userId, user.id)))
  ).map((b) => b.id);
  const exports = batchIds.length
    ? await db
        .select({ url: schema.videos.exportUrl })
        .from(schema.videos)
        .where(and(inArray(schema.videos.batchId, batchIds), eq(schema.videos.userId, user.id)))
    : [];
  // Batches and videos cascade from the song row.
  await db.delete(schema.songs).where(and(eq(schema.songs.id, song.id), eq(schema.songs.userId, user.id)));
  await deleteBlobs(user.id, [song.audioUrl, ...exports.map((e) => e.url)]);
  return NextResponse.json({ ok: true });
});
