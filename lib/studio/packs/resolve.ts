import "server-only";
import { cacheLife } from "next/cache";
import { getPack } from "@/lib/studio/packs";
import { packSource, type ProceduralCollection } from "@/lib/studio/packs/sources";
import { hashString } from "@/lib/studio/prng";
import type { ClipSource, ScenePack } from "@/lib/studio/types";

export type PackSourceKind = "pexels" | "commons" | "procedural";
export type PackClips = { pack: ScenePack; clips: ClipSource[]; source: PackSourceKind };
export type PackPreview = { url: string; thumbnailUrl?: string; clipId: string; source: PackSourceKind };

const UA = "0dB.studio/1.0 (scene pack footage search)";
const PROCEDURAL_DURATION = 600;

// ---------- Pexels ----------
type PexelsFile = { quality: string | null; file_type: string; width: number | null; height: number | null; link: string };
type PexelsVideo = { id: number; width: number; height: number; duration: number; image: string; url?: string; user?: { name?: string }; video_files: PexelsFile[] };
export type StockClip = { url: string; durationSec: number; width: number; height: number; thumbnailUrl?: string; attribution?: string; sourceId: string };

// Portrait mp4 around 720–1080 px wide; otherwise the closest available.
export function pickPexelsFile(files: PexelsFile[]): PexelsFile | null {
  const mp4 = files.filter((f) => f.file_type === "video/mp4" && f.width && f.height);
  if (!mp4.length) return null;
  const portrait = mp4.filter((f) => f.height! >= f.width!);
  const pool = portrait.length ? portrait : mp4;
  const short = (f: PexelsFile) => Math.min(f.width!, f.height!);
  const inRange = pool.filter((f) => short(f) >= 720 && short(f) <= 1080).sort((a, b) => short(a) - short(b));
  if (inRange.length) return inRange[0];
  return pool.sort((a, b) => Math.abs(short(a) - 900) - Math.abs(short(b) - 900))[0];
}

export async function searchPexels(query: string, perPage: number, page = 1): Promise<StockClip[]> {
  const key = process.env.PEXELS_API_KEY;
  if (!key) return [];
  const url = new URL("https://api.pexels.com/videos/search");
  url.searchParams.set("query", query);
  url.searchParams.set("orientation", "portrait");
  url.searchParams.set("per_page", String(Math.min(80, perPage)));
  url.searchParams.set("page", String(page));
  const res = await fetch(url, { headers: { Authorization: key }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Pexels ${res.status}`);
  const data = (await res.json()) as { videos?: PexelsVideo[] };
  const out: StockClip[] = [];
  for (const v of data.videos ?? []) {
    const f = pickPexelsFile(v.video_files ?? []);
    if (!f) continue;
    out.push({
      sourceId: `pexels:${v.id}`,
      url: f.link,
      durationSec: v.duration,
      width: f.width ?? v.width,
      height: f.height ?? v.height,
      thumbnailUrl: v.image,
      attribution: v.user?.name ? `Video by ${v.user.name} on Pexels` : "Video from Pexels",
    });
  }
  return out;
}

// ---------- Wikimedia Commons (keyless; upload.wikimedia.org sends Access-Control-Allow-Origin: *) ----------
type CommonsDerivative = { src: string; type: string; transcodekey?: string; width: number; height: number };
type CommonsInfo = {
  url: string;
  size?: number;
  width: number;
  height: number;
  duration?: number;
  mediatype?: string;
  thumburl?: string;
  derivatives?: CommonsDerivative[];
  extmetadata?: Record<string, { value?: string } | undefined>;
};
type CommonsPage = { title: string; index?: number; videoinfo?: CommonsInfo[] };

const stripHtml = (s: string) =>
  s
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

function pickCommonsSource(info: CommonsInfo): { url: string; width: number; height: number } | null {
  const ders = (info.derivatives ?? []).filter((d) => /^https:\/\/upload\.wikimedia\.org\//.test(d.src) && /^video\/(webm|mp4)/.test(d.type));
  const scored = ders
    .map((d) => ({ d, short: Math.min(d.width, d.height) }))
    .filter((x) => x.short > 0 && x.short <= 720 && (x.d.transcodekey ?? "").length > 0)
    .sort((a, b) => b.short - a.short);
  if (scored.length) return { url: scored[0].d.src, width: scored[0].d.width, height: scored[0].d.height };
  // Small originals are fine to stream as-is.
  if (/^https:\/\/upload\.wikimedia\.org\//.test(info.url) && /\.(webm|mp4)(\?|$)/i.test(info.url) && (info.size ?? Infinity) < 40 * 1024 * 1024) {
    return { url: info.url, width: info.width, height: info.height };
  }
  return null;
}

export async function searchCommons(query: string, limit: number): Promise<StockClip[]> {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  const params: Record<string, string> = {
    action: "query",
    format: "json",
    generator: "search",
    gsrnamespace: "6",
    gsrsearch: `filetype:video ${query}`,
    gsrlimit: String(Math.min(50, limit)),
    prop: "videoinfo",
    viprop: "url|size|mediatype|derivatives|extmetadata",
    viurlwidth: "360",
    viextmetadatafilter: "Artist|LicenseShortName|ObjectName",
    origin: "*",
  };
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { headers: { "User-Agent": UA, "Api-User-Agent": UA }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Commons ${res.status}`);
  const data = (await res.json()) as { query?: { pages?: Record<string, CommonsPage> } };
  const pages = Object.values(data.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const out: StockClip[] = [];
  for (const p of pages) {
    const info = p.videoinfo?.[0];
    if (!info || (info.mediatype && info.mediatype !== "VIDEO")) continue;
    const dur = info.duration ?? 0;
    if (dur < 3 || dur > 600) continue;
    const src = pickCommonsSource(info);
    if (!src) continue;
    const meta = info.extmetadata ?? {};
    const title = stripHtml(meta.ObjectName?.value ?? p.title.replace(/^File:/, "").replace(/\.[a-z0-9]+$/i, ""));
    const artist = stripHtml(meta.Artist?.value ?? "") || "Unknown author";
    const license = stripHtml(meta.LicenseShortName?.value ?? "") || "see file page";
    out.push({
      sourceId: `commons:${p.title}`,
      url: src.url,
      durationSec: dur,
      width: src.width,
      height: src.height,
      thumbnailUrl: info.thumburl,
      attribution: `“${title.slice(0, 120)}” by ${artist.slice(0, 120)}, ${license}, via Wikimedia Commons`,
    });
  }
  return out;
}

// ---------- Procedural fallback ----------
function proceduralPackClips(pack: ScenePack, collections: ProceduralCollection[], count: number): ClipSource[] {
  const base = (hashString(pack.id) % 90000) * 100;
  const cols = collections.length ? collections : (["night-drive"] as ProceduralCollection[]);
  return Array.from({ length: count }, (_, n) => ({
    id: `proc:${cols[n % cols.length]}:${base + n}`,
    url: "",
    durationSec: PROCEDURAL_DURATION,
    width: 1080,
    height: 1920,
    kind: "pack" as const,
    name: `${pack.name} ${n + 1}`,
    packId: pack.id,
  }));
}

function toPackClips(pack: ScenePack, found: StockClip[]): ClipSource[] {
  const seen = new Set<string>();
  const out: ClipSource[] = [];
  for (const c of found) {
    if (seen.has(c.sourceId) || seen.has(c.url)) continue;
    seen.add(c.sourceId);
    seen.add(c.url);
    out.push({
      id: `pack:${pack.id}:${out.length + 1}`,
      url: c.url,
      durationSec: Math.round(c.durationSec * 100) / 100,
      width: c.width,
      height: c.height,
      thumbnailUrl: c.thumbnailUrl,
      kind: "pack",
      name: `${pack.name} ${out.length + 1}`,
      packId: pack.id,
      attribution: c.attribution,
    });
    if (out.length >= pack.clipCount) break;
  }
  return out;
}

async function collect(queries: string[], need: number, search: (q: string, n: number) => Promise<StockClip[]>) {
  const all: StockClip[] = [];
  let failed = 0;
  for (const q of queries) {
    try {
      all.push(...(await search(q, Math.max(10, Math.ceil(need / queries.length) + 10))));
    } catch (err) {
      failed++;
      console.warn("scene pack search failed", q, err instanceof Error ? err.message : err);
    }
    if (new Set(all.map((c) => c.sourceId)).size >= need) break;
  }
  return { all, failed: failed === queries.length && queries.length > 0 };
}

// Minimum real clips before a pack prefers footage over the generated fallback.
const MIN_REAL = 4;

export async function resolvePackClips(id: string): Promise<PackClips | null> {
  "use cache";
  const pack = getPack(id);
  if (!pack) {
    cacheLife("days");
    return null;
  }
  const src = packSource(id);
  let transient = false;
  if (process.env.PEXELS_API_KEY && src.pexels.length) {
    const r = await collect(src.pexels, pack.clipCount, searchPexels);
    transient ||= r.failed;
    const clips = toPackClips(pack, r.all);
    if (clips.length >= MIN_REAL) {
      cacheLife("days");
      return { pack, clips, source: "pexels" };
    }
  }
  if (src.commons.length) {
    const r = await collect(src.commons, pack.clipCount, searchCommons);
    transient ||= r.failed;
    const clips = toPackClips(pack, r.all);
    if (clips.length >= MIN_REAL) {
      cacheLife("days");
      return { pack, clips, source: "commons" };
    }
  }
  // Offline or nothing found: generated footage always works. Retry the network sooner if it failed.
  if (transient) cacheLife("minutes");
  else cacheLife("days");
  return { pack, clips: proceduralPackClips(pack, src.procedural, Math.min(pack.clipCount, 24)), source: "procedural" };
}

export async function resolvePackPreview(id: string): Promise<PackPreview | null> {
  "use cache";
  const pack = getPack(id);
  if (!pack) {
    cacheLife("days");
    return null;
  }
  const src = packSource(id);
  let transient = false;
  try {
    if (process.env.PEXELS_API_KEY && src.pexels[0]) {
      const [c] = await searchPexels(src.pexels[0], 3);
      if (c) {
        cacheLife("days");
        return { url: c.url, thumbnailUrl: c.thumbnailUrl, clipId: `pack:${pack.id}:1`, source: "pexels" };
      }
    }
    if (src.commons[0]) {
      const [c] = await searchCommons(src.commons[0], 8);
      if (c) {
        cacheLife("days");
        return { url: c.url, thumbnailUrl: c.thumbnailUrl, clipId: `pack:${pack.id}:1`, source: "commons" };
      }
    }
  } catch {
    transient = true;
  }
  if (transient) cacheLife("minutes");
  else cacheLife("days");
  const [p] = proceduralPackClips(pack, src.procedural, 1);
  return { url: "", clipId: p.id, source: "procedural" };
}
