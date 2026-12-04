import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { assertOwnedUrls, blobUrl, glyphsSchema, HttpError, requireDb, route } from "@/lib/studio/server/common";

export const GET = route(async () => {
  requireDb();
  const user = await requireUser();
  const fonts = await getDb()
    .select()
    .from(schema.fonts)
    .where(eq(schema.fonts.userId, user.id))
    .orderBy(desc(schema.fonts.createdAt));
  return NextResponse.json({ fonts });
});

const createSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    fileUrl: blobUrl.optional(),
    glyphs: glyphsSchema.optional(),
  })
  .refine((b) => !!b.fileUrl !== !!b.glyphs, "Provide either a font file or drawn glyphs");

export const POST = route(async (req: Request) => {
  requireDb();
  const user = await requireUser();
  const body = createSchema.parse(await req.json());
  assertOwnedUrls(user.id, body.fileUrl);
  if (body.glyphs && Object.keys(body.glyphs).filter((k) => k !== "__meta").length === 0) {
    throw new HttpError(400, "Draw at least one glyph first.");
  }
  const [font] = await getDb()
    .insert(schema.fonts)
    .values({ userId: user.id, name: body.name, fileUrl: body.fileUrl ?? null, glyphs: body.glyphs ?? null })
    .returning();
  return NextResponse.json({ font }, { status: 201 });
});
