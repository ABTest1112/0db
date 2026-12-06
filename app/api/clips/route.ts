import { NextResponse, type NextRequest } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { schema } from "@/lib/db";
import { assertOwnedUrls, blobUrl, requireDb, route } from "@/lib/studio/server/common";

export const GET = route(async (req: NextRequest) => {
  const db = requireDb();
  const user = await requireUser();
  const collection = req.nextUrl.searchParams.get("collection");
  const where = collection
    ? and(eq(schema.clips.userId, user.id), eq(schema.clips.collection, collection.slice(0, 200)))
    : eq(schema.clips.userId, user.id);
  const clips = await db.select().from(schema.clips).where(where).orderBy(desc(schema.clips.createdAt));
  return NextResponse.json({ clips });
});

const createSchema = z.object({
  collection: z.string().trim().min(1).max(200).default("My clips"),
  url: blobUrl,
  thumbnailUrl: blobUrl.nullable().optional(),
  durationSec: z.number().min(0).max(24 * 3600),
  width: z.number().int().min(0).max(16384).nullable().optional(),
  height: z.number().int().min(0).max(16384).nullable().optional(),
  sizeBytes: z.number().int().min(0).max(2 ** 31 - 1),
});

// Registers a clip the browser already uploaded to Blob via /api/upload.
export const POST = route(async (req: Request) => {
  const db = requireDb();
  const user = await requireUser();
  const body = createSchema.parse(await req.json());
  assertOwnedUrls(user.id, body.url, body.thumbnailUrl);
  const [clip] = await db
    .insert(schema.clips)
    .values({
      userId: user.id,
      collection: body.collection,
      url: body.url,
      thumbnailUrl: body.thumbnailUrl ?? null,
      durationSec: body.durationSec,
      width: body.width ?? null,
      height: body.height ?? null,
      sizeBytes: body.sizeBytes,
    })
    .returning();
  return NextResponse.json({ clip }, { status: 201 });
});

const patchSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(500),
  collection: z.string().trim().min(1).max(200),
});

// Name a set of clips so it shows up under "Your scenepacks".
export const PATCH = route(async (req: Request) => {
  const db = requireDb();
  const user = await requireUser();
  const body = patchSchema.parse(await req.json());
  const clips = await db
    .update(schema.clips)
    .set({ collection: body.collection })
    .where(and(eq(schema.clips.userId, user.id), inArray(schema.clips.id, body.ids)))
    .returning();
  return NextResponse.json({ clips });
});
