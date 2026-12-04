import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { NotConfiguredError } from "@/lib/api";
import { env, features } from "@/lib/env";
import { clientIp, HttpError, rateLimit, route } from "@/lib/studio/server/common";

type PexelsFile = { quality: string | null; file_type: string; width: number | null; height: number | null; link: string };
type PexelsVideo = { id: number; width: number; height: number; duration: number; image: string; video_files: PexelsFile[] };

const querySchema = z.object({
  query: z.string().trim().min(1).max(80),
  page: z.coerce.number().int().min(1).max(50).default(1),
});

function pickFile(files: PexelsFile[]): PexelsFile | null {
  const mp4 = files.filter((f) => f.file_type === "video/mp4" && f.width && f.height && f.height >= f.width);
  if (!mp4.length) return null;
  // Smallest portrait file that is at least ~720p wide; otherwise the largest available.
  const good = mp4.filter((f) => (f.width ?? 0) >= 720).sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
  return good[0] ?? mp4.sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0];
}

export const GET = route(async (req: NextRequest) => {
  if (!features.stockClips) throw new NotConfiguredError("Stock clips", ["PEXELS_API_KEY"]);
  const rl = rateLimit(`stock:${clientIp(req)}`, 60, 60_000);
  if (!rl.ok) throw new HttpError(429, "Too many searches. Try again in a minute.");
  const { query, page } = querySchema.parse({
    query: req.nextUrl.searchParams.get("query") ?? "",
    page: req.nextUrl.searchParams.get("page") ?? 1,
  });
  const url = new URL("https://api.pexels.com/videos/search");
  url.searchParams.set("query", query);
  url.searchParams.set("orientation", "portrait");
  url.searchParams.set("per_page", "18");
  url.searchParams.set("page", String(page));
  const res = await fetch(url, { headers: { Authorization: env.PEXELS_API_KEY! } });
  if (!res.ok) throw new HttpError(502, "The stock clip library didn't respond. Try again.");
  const data = (await res.json()) as { videos?: PexelsVideo[]; total_results?: number };
  const clips = (data.videos ?? [])
    .map((v) => {
      const f = pickFile(v.video_files ?? []);
      if (!f) return null;
      return {
        id: `pexels:${v.id}`,
        url: f.link,
        durationSec: v.duration,
        width: f.width ?? v.width,
        height: f.height ?? v.height,
        thumbnailUrl: v.image,
        kind: "stock" as const,
        name: `Pexels ${v.id}`,
      };
    })
    .filter((c) => c !== null);
  return NextResponse.json({ clips, page, total: data.total_results ?? clips.length, attribution: "Videos provided by Pexels" });
});
