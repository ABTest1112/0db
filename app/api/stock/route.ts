import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { searchCommons, searchPexels, type StockClip } from "@/lib/studio/packs/resolve";
import { clientIp, HttpError, rateLimit, route } from "@/lib/studio/server/common";
import type { ClipSource } from "@/lib/studio/types";

const querySchema = z.object({
  query: z.string().trim().min(1).max(80),
  page: z.coerce.number().int().min(1).max(50).default(1),
});

// Free-text footage search: Pexels when PEXELS_API_KEY is set, otherwise Wikimedia Commons (no key needed).
export const GET = route(async (req: NextRequest) => {
  const rl = rateLimit(`stock:${clientIp(req)}`, 60, 60_000);
  if (!rl.ok) throw new HttpError(429, "Too many searches. Try again in a minute.");
  const { query, page } = querySchema.parse({
    query: req.nextUrl.searchParams.get("query") ?? "",
    page: req.nextUrl.searchParams.get("page") ?? 1,
  });
  const pexels = Boolean(process.env.PEXELS_API_KEY);
  let found: StockClip[];
  try {
    found = pexels ? await searchPexels(query, 18, page) : await searchCommons(query, 24);
  } catch {
    throw new HttpError(502, "The stock clip library didn't respond. Try again.");
  }
  const clips: ClipSource[] = found.map((c) => ({
    id: c.sourceId,
    url: c.url,
    durationSec: c.durationSec,
    width: c.width,
    height: c.height,
    thumbnailUrl: c.thumbnailUrl,
    kind: "stock",
    name: query,
    attribution: c.attribution,
  }));
  return NextResponse.json({
    clips,
    page,
    total: clips.length,
    attribution: pexels ? "Videos provided by Pexels" : "Videos from Wikimedia Commons",
  });
});
