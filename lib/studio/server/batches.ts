import "server-only";
import { asc, eq } from "drizzle-orm";
import type { z } from "zod";
import { getDb, schema } from "@/lib/db";
import type { Song } from "@/lib/db/schema";
import type { videoSpecSchema } from "./common";

type SpecInput = z.infer<typeof videoSpecSchema>;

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
