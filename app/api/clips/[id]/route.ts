import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { deleteBlobs, notFound, requireDb, route, type IdParams } from "@/lib/studio/server/common";

export const DELETE = route(async (_req: Request, { params }: IdParams) => {
  requireDb();
  const user = await requireUser();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) throw notFound();
  const [clip] = await getDb()
    .delete(schema.clips)
    .where(and(eq(schema.clips.id, id), eq(schema.clips.userId, user.id)))
    .returning();
  if (!clip) throw notFound();
  await deleteBlobs(user.id, [clip.url, clip.thumbnailUrl]);
  return NextResponse.json({ ok: true });
});
