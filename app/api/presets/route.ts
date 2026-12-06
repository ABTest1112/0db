import { NextResponse } from "next/server";
import { and, count, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { batchSettingsSchema, clipSourceSchema, HttpError, requireDb, route } from "@/lib/studio/server/common";

const kindSchema = z.enum(["variations", "footage", "recent"]);
const MAX_PER_KIND = 50;

const createSchema = z.object({
  name: z.string().trim().min(1).max(80),
  kind: kindSchema,
  data: z
    .object({
      settings: batchSettingsSchema.shape.generation.optional(),
      footage: batchSettingsSchema.shape.footage.optional(),
      clips: z.array(clipSourceSchema).max(800).optional(),
    })
    .refine((d) => d.settings || d.footage, "Nothing to save"),
});

function toJson(p: typeof schema.presets.$inferSelect) {
  return { id: p.id, name: p.name, kind: p.kind, data: p.data, createdAt: p.createdAt };
}

export const GET = route(async (req: Request) => {
  requireDb();
  const user = await requireUser();
  const kind = kindSchema.parse(new URL(req.url).searchParams.get("kind") ?? "variations");
  const rows = await getDb()
    .select()
    .from(schema.presets)
    .where(and(eq(schema.presets.userId, user.id), eq(schema.presets.kind, kind)))
    .orderBy(desc(schema.presets.createdAt))
    .limit(MAX_PER_KIND);
  return NextResponse.json({ presets: rows.map(toJson) });
});

export const POST = route(async (req: Request) => {
  requireDb();
  const user = await requireUser();
  const body = createSchema.parse(await req.json());
  const db = getDb();
  const mine = and(eq(schema.presets.userId, user.id), eq(schema.presets.kind, body.kind));
  // "Recent" is a single slot that the latest saved settings overwrite.
  if (body.kind === "recent") await db.delete(schema.presets).where(mine);
  else {
    const [{ n }] = await db.select({ n: count() }).from(schema.presets).where(mine);
    if (n >= MAX_PER_KIND) throw new HttpError(400, "You have too many saved presets. Delete one first.");
  }
  const [preset] = await db
    .insert(schema.presets)
    .values({ userId: user.id, name: body.name, kind: body.kind, data: body.data })
    .returning();
  return NextResponse.json({ preset: toJson(preset) }, { status: 201 });
});
