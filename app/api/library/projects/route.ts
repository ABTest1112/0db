import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { requireDb, route } from "@/lib/studio/server/common";
import { listProjects } from "@/lib/studio/server/library";

const querySchema = z.object({ limit: z.coerce.number().int().min(1).max(500).optional() });

// The signed-in user's saved batches, newest first (browser-local batches are merged on the client).
export const GET = route(async (req: Request) => {
  requireDb();
  const user = await requireUser();
  const { limit } = querySchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  return NextResponse.json({ projects: await listProjects(user.id, limit) });
});
