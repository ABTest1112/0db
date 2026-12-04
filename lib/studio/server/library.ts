import "server-only";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { User } from "@/lib/db/schema";
import { getLimits } from "@/lib/usage";
import type { VideoSpec } from "@/lib/studio/types";
import type { RemoteLibrary } from "@/components/studio/library";

export async function getRemoteLibrary(user: User): Promise<RemoteLibrary> {
  const db = getDb();
  const [songs, batches, limits] = await Promise.all([
    db.select().from(schema.songs).where(eq(schema.songs.userId, user.id)).orderBy(desc(schema.songs.createdAt)),
    db
      .select({
        id: schema.batches.id,
        name: schema.batches.name,
        songId: schema.batches.songId,
        createdAt: schema.batches.createdAt,
      })
      .from(schema.batches)
      .where(eq(schema.batches.userId, user.id))
      .orderBy(desc(schema.batches.createdAt)),
    getLimits(user),
  ]);
  const ids = batches.map((b) => b.id);
  const videos = ids.length
    ? await db
        .select({ batchId: schema.videos.batchId, spec: schema.videos.spec })
        .from(schema.videos)
        .where(inArray(schema.videos.batchId, ids))
        .orderBy(asc(schema.videos.createdAt), asc(schema.videos.id))
    : [];
  const first = new Map<string, VideoSpec>();
  const counts = new Map<string, number>();
  for (const v of videos) {
    if (!first.has(v.batchId)) first.set(v.batchId, v.spec as VideoSpec);
    counts.set(v.batchId, (counts.get(v.batchId) ?? 0) + 1);
  }
  const titles = new Map(songs.map((s) => [s.id, s.title]));
  const batchCounts = new Map<string, number>();
  for (const b of batches) batchCounts.set(b.songId, (batchCounts.get(b.songId) ?? 0) + 1);
  return {
    songs: songs.map((s) => ({
      id: s.id,
      title: s.title,
      durationSec: s.durationSec,
      createdAt: s.createdAt.toISOString(),
      batchCount: batchCounts.get(s.id) ?? 0,
    })),
    batches: batches.map((b) => ({
      id: b.id,
      name: b.name,
      songTitle: titles.get(b.songId) ?? "Untitled",
      createdAt: b.createdAt.toISOString(),
      videoCount: counts.get(b.id) ?? 0,
      firstSpec: first.get(b.id) ?? null,
    })),
    exports: limits.exports,
    songsStored: limits.songs,
    planName: limits.plan.name,
  };
}
