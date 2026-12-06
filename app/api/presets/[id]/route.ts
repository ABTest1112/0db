import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { notFound, requireDb, route, type IdParams } from "@/lib/studio/server/common";

export const DELETE = route(async (_req: Request, { params }: IdParams) => {
  requireDb();
  const user = await requireUser();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) throw notFound();
  const [row] = await getDb()
    .delete(schema.presets)
    .where(and(eq(schema.presets.id, id), eq(schema.presets.userId, user.id)))
    .returning({ id: schema.presets.id });
  if (!row) throw notFound();
  return NextResponse.json({ ok: true });
});
