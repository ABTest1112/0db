import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { requireDb, route } from "@/lib/studio/server/common";
import { getMediaLibrary } from "@/lib/studio/server/library";

// Songs, clips and fonts the signed-in user uploaded, plus storage usage against their plan.
export const GET = route(async () => {
  requireDb();
  const user = await requireUser();
  return NextResponse.json(await getMediaLibrary(user));
});
