import { NextResponse } from "next/server";
import { count, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { assertOwnedUrls, blobUrl, captionStyleDefSchema, HttpError, rateLimit, requireDb, route } from "@/lib/studio/server/common";

const MAX_FONTS = 200;

const columns = {
  id: schema.fonts.id,
  name: schema.fonts.name,
  fileUrl: schema.fonts.fileUrl,
  style: schema.fonts.style,
  createdAt: schema.fonts.createdAt,
};

export const GET = route(async () => {
  requireDb();
  const user = await requireUser();
  const rows = await getDb()
    .select(columns)
    .from(schema.fonts)
    .where(eq(schema.fonts.userId, user.id))
    .orderBy(desc(schema.fonts.createdAt));
  // Legacy hand-drawn glyph fonts (no file, no style) are no longer usable.
  return NextResponse.json({ userId: user.id, fonts: rows.filter((r) => r.fileUrl || r.style) });
});

const createSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    fileUrl: blobUrl.optional(),
    style: captionStyleDefSchema.optional(),
  })
  .refine((b) => !!b.fileUrl || !!b.style, "Provide a style or a font file");

export const POST = route(async (req: Request) => {
  requireDb();
  const user = await requireUser();
  const limit = rateLimit(`fonts:${user.id}`, 30, 60_000);
  if (!limit.ok) throw new HttpError(429, "Too many requests. Try again in a moment.", { retryAfter: limit.retryAfter });
  const body = createSchema.parse(await req.json());
  assertOwnedUrls(user.id, body.fileUrl);
  if (body.fileUrl && !decodeURIComponent(body.fileUrl).includes(`fonts/${user.id}/`)) {
    throw new HttpError(400, "That file isn't a font upload.");
  }
  const db = getDb();
  const [{ n }] = await db.select({ n: count() }).from(schema.fonts).where(eq(schema.fonts.userId, user.id));
  if (n >= MAX_FONTS) throw new HttpError(400, `You can keep up to ${MAX_FONTS} fonts. Delete one to add another.`);
  const [font] = await db
    .insert(schema.fonts)
    .values({ userId: user.id, name: body.name, fileUrl: body.fileUrl ?? null, style: body.style ?? null })
    .returning(columns);
  return NextResponse.json({ font }, { status: 201 });
});
