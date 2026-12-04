import { NextResponse } from "next/server";
import { count, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { schema } from "@/lib/db";
import { getPlan } from "@/lib/plans";
import { assertOwnedUrls, blobUrl, HttpError, lyricsSchema, requireDb, route } from "@/lib/studio/server/common";

export const GET = route(async () => {
  const db = requireDb();
  const user = await requireUser();
  const songs = await db
    .select()
    .from(schema.songs)
    .where(eq(schema.songs.userId, user.id))
    .orderBy(desc(schema.songs.createdAt));
  const batchCounts = await db
    .select({ songId: schema.batches.songId, n: count() })
    .from(schema.batches)
    .where(eq(schema.batches.userId, user.id))
    .groupBy(schema.batches.songId);
  const counts = new Map(batchCounts.map((r) => [r.songId, Number(r.n)]));
  return NextResponse.json({ songs: songs.map((s) => ({ ...s, batchCount: counts.get(s.id) ?? 0 })) });
});

const createSchema = z.object({
  title: z.string().trim().min(1).max(200),
  artist: z.string().trim().max(200).optional(),
  audioUrl: blobUrl,
  durationSec: z.number().min(0).max(60 * 60),
  sizeBytes: z.number().int().min(0).max(2 ** 31 - 1),
  bpm: z.number().min(0).max(400).nullable().optional(),
  beats: z.array(z.number().min(0).max(3600)).max(20000).optional(),
  lyrics: lyricsSchema.optional(),
  lyricsLanguage: z.string().max(40).nullable().optional(),
});

export const POST = route(async (request: Request) => {
  const db = requireDb();
  const user = await requireUser();
  const body = createSchema.parse(await request.json());
  assertOwnedUrls(user.id, body.audioUrl);
  const plan = getPlan(user.plan);
  const [row] = await db.select({ n: count() }).from(schema.songs).where(eq(schema.songs.userId, user.id));
  if (Number(row?.n ?? 0) >= plan.songsStored) {
    throw new HttpError(
      402,
      `Your ${plan.name} plan stores ${plan.songsStored} song${plan.songsStored === 1 ? "" : "s"} at once. Delete one in the Studio or upgrade.`,
      { upgrade: true, limit: plan.songsStored },
    );
  }
  const [song] = await db
    .insert(schema.songs)
    .values({
      userId: user.id,
      title: body.title,
      artist: body.artist ?? null,
      audioUrl: body.audioUrl,
      durationSec: body.durationSec,
      sizeBytes: body.sizeBytes,
      bpm: body.bpm ?? null,
      beats: body.beats ?? [],
      lyrics: body.lyrics ?? [],
      lyricsLanguage: body.lyricsLanguage ?? null,
    })
    .returning();
  return NextResponse.json({ song }, { status: 201 });
});
