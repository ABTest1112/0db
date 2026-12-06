import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { captionStyleDefSchema, deleteBlobs, notFound, requireDb, route, type IdParams } from "@/lib/studio/server/common";

function validId(id: string) {
  if (!z.string().uuid().safeParse(id).success) throw notFound();
}

const columns = {
  id: schema.fonts.id,
  name: schema.fonts.name,
  fileUrl: schema.fonts.fileUrl,
  style: schema.fonts.style,
  createdAt: schema.fonts.createdAt,
};

const patchSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    style: captionStyleDefSchema.optional(),
  })
  .refine((b) => b.name !== undefined || b.style !== undefined, "Nothing to update");

export const PATCH = route(async (req: Request, { params }: IdParams) => {
  requireDb();
  const user = await requireUser();
  const { id } = await params;
  validId(id);
  const body = patchSchema.parse(await req.json());
  const [font] = await getDb()
    .update(schema.fonts)
    .set(body)
    .where(and(eq(schema.fonts.id, id), eq(schema.fonts.userId, user.id)))
    .returning(columns);
  if (!font) throw notFound();
  return NextResponse.json({ font });
});

export const DELETE = route(async (_req: Request, { params }: IdParams) => {
  requireDb();
  const user = await requireUser();
  const { id } = await params;
  validId(id);
  const [font] = await getDb()
    .delete(schema.fonts)
    .where(and(eq(schema.fonts.id, id), eq(schema.fonts.userId, user.id)))
    .returning();
  if (!font) throw notFound();
  await deleteBlobs(user.id, [font.fileUrl]);
  return NextResponse.json({ ok: true });
});
