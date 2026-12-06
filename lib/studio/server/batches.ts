import "server-only";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { z } from "zod";
import { getDb, schema } from "@/lib/db";
import type { Song } from "@/lib/db/schema";
import type { videoSpecSchema } from "./common";

type SpecInput = z.infer<typeof videoSpecSchema>;

// Most versions a batch may hold: up to 3 footage sources x 48 versions.
export const MAX_BATCH_VIDEOS = 144;

// Never trust client-provided song references inside a spec.
export function sanitizeSpec(spec: SpecInput, song: Song) {
  return { ...spec, songId: song.id, audioUrl: song.audioUrl };
}

export async function insertVideos(userId: string, batchId: string, song: Song, specs: SpecInput[]) {
  if (!specs.length) return [];
  return getDb()
    .insert(schema.videos)
    .values(specs.map((spec) => ({ userId, batchId, spec: sanitizeSpec(spec, song) })))
    .returning();
}

export async function batchVideos(batchId: string) {
  return getDb().select().from(schema.videos).where(eq(schema.videos.batchId, batchId)).orderBy(asc(schema.videos.createdAt), asc(schema.videos.id));
}

// Regenerate: drop every version without an export, insert the new ones. Returns the batch's full list.
export async function replaceBatchVideos(userId: string, batchId: string, song: Song, specs: SpecInput[]) {
  const db = getDb();
  const inserted = await insertVideos(userId, batchId, song, specs);
  const keep = new Set(inserted.map((v) => v.id));
  const stale = (
    await db
      .select({ id: schema.videos.id })
      .from(schema.videos)
      .where(and(eq(schema.videos.batchId, batchId), eq(schema.videos.userId, userId), isNull(schema.videos.exportUrl)))
  )
    .map((v) => v.id)
    .filter((id) => !keep.has(id));
  if (stale.length) {
    await db.delete(schema.videos).where(and(inArray(schema.videos.id, stale), eq(schema.videos.userId, userId)));
  }
  const kept = (await batchVideos(batchId)).filter((v) => !keep.has(v.id));
  return [...kept, ...inserted];
}

export async function updateVideoSpecs(userId: string, batchId: string, song: Song, updates: { id: string; spec: SpecInput }[]) {
  const db = getDb();
  const out = [];
  for (const u of updates) {
    const [row] = await db
      .update(schema.videos)
      .set({ spec: sanitizeSpec(u.spec, song) })
      .where(and(eq(schema.videos.id, u.id), eq(schema.videos.batchId, batchId), eq(schema.videos.userId, userId)))
      .returning();
    if (row) out.push(row);
  }
  return out;
}
