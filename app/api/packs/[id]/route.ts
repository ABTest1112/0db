import { NextResponse } from "next/server";
import { resolvePackClips } from "@/lib/studio/packs/resolve";
import { clientIp, HttpError, notFound, rateLimit, route, type IdParams } from "@/lib/studio/server/common";

// Clips for one scene pack: Pexels (with PEXELS_API_KEY) → Wikimedia Commons → generated footage.
export const GET = route(async (req: Request, { params }: IdParams) => {
  const { id } = await params;
  if (!/^[a-z0-9-]{1,60}$/.test(id)) throw notFound();
  const rl = rateLimit(`packs:${clientIp(req)}`, 120, 60_000);
  if (!rl.ok) throw new HttpError(429, "Too many requests. Try again in a minute.", { retryAfter: rl.retryAfter });
  const result = await resolvePackClips(id);
  if (!result) throw notFound();
  return NextResponse.json(result, { headers: { "Cache-Control": "public, max-age=600, s-maxage=3600" } });
});
