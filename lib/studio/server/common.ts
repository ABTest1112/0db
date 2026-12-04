import "server-only";
import { z } from "zod";
import { del } from "@vercel/blob";
import { and, eq, sum } from "drizzle-orm";
import { features, env } from "@/lib/env";
import { handle, NotConfiguredError } from "@/lib/api";
import { getDb, schema } from "@/lib/db";
import { deleteLocalFile, LOCAL_FILES_PREFIX } from "@/lib/storage/local";
import { CAPTION_PRESET_IDS } from "@/lib/studio/types";

export function requireDb() {
  if (!features.db) throw new NotConfiguredError("The database", ["DATABASE_URL"]);
  return getDb();
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export function errorResponse(err: HttpError) {
  return Response.json({ error: err.message, ...err.extra }, { status: err.status });
}

// handle() + HttpError mapping for studio routes.
export function route<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return handle(async (...args: A) => {
    try {
      return await fn(...args);
    } catch (err) {
      if (err instanceof HttpError) return errorResponse(err);
      throw err;
    }
  });
}

export const notFound = () => new HttpError(404, "Not found");

export type IdParams = { params: Promise<{ id: string }> };

// Only accept media we host. Prevents storing arbitrary URLs that other services might fetch (SSRF).
export function isBlobUrl(url: string) {
  if (url.startsWith(LOCAL_FILES_PREFIX) && !url.includes("..")) return true;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && (u.hostname.endsWith(".blob.vercel-storage.com") || u.hostname === "blob.vercel-storage.com");
  } catch {
    return false;
  }
}

export const blobUrl = z.string().max(2048).refine(isBlobUrl, "Must be a file uploaded to this app");

// Uploads are namespaced as <folder>/<userId>/<file> by /api/upload, so ownership is checkable from the URL.
export const UPLOAD_PATH = /^(songs|clips|fonts|exports)\/([0-9a-f-]{36})\/[^/]{1,200}$/;

export function isOwnedBlobUrl(url: string | null | undefined, userId: string): url is string {
  if (!url || !isBlobUrl(url)) return false;
  const p = url.startsWith(LOCAL_FILES_PREFIX) ? url.slice(LOCAL_FILES_PREFIX.length) : new URL(url).pathname.slice(1);
  const m = decodeURIComponent(p).match(UPLOAD_PATH);
  return !!m && m[2] === userId;
}

export function assertOwnedUrls(userId: string, ...urls: (string | null | undefined)[]) {
  for (const u of urls) if (u && !isOwnedBlobUrl(u, userId)) throw new HttpError(400, "That file doesn't belong to your account.");
}

export async function deleteBlobs(userId: string, urls: (string | null | undefined)[]) {
  const list = urls.filter((u): u is string => isOwnedBlobUrl(u, userId));
  if (!list.length) return;
  const local = list.filter((u) => u.startsWith(LOCAL_FILES_PREFIX));
  const remote = list.filter((u) => !u.startsWith(LOCAL_FILES_PREFIX));
  try {
    await Promise.all(local.map(deleteLocalFile));
    if (remote.length && features.storage === "blob") await del(remote, { token: env.BLOB_READ_WRITE_TOKEN });
  } catch (err) {
    console.error("blob delete failed", err);
  }
}

export async function storageUsed(userId: string): Promise<number> {
  const db = getDb();
  const [s] = await db.select({ n: sum(schema.songs.sizeBytes) }).from(schema.songs).where(eq(schema.songs.userId, userId));
  const [c] = await db.select({ n: sum(schema.clips.sizeBytes) }).from(schema.clips).where(eq(schema.clips.userId, userId));
  return Number(s?.n ?? 0) + Number(c?.n ?? 0);
}

export async function ownedSong(userId: string, id: string) {
  if (!z.string().uuid().safeParse(id).success) return null;
  const [row] = await getDb()
    .select()
    .from(schema.songs)
    .where(and(eq(schema.songs.id, id), eq(schema.songs.userId, userId)))
    .limit(1);
  return row ?? null;
}

export async function ownedBatch(userId: string, id: string) {
  if (!z.string().uuid().safeParse(id).success) return null;
  const [row] = await getDb()
    .select()
    .from(schema.batches)
    .where(and(eq(schema.batches.id, id), eq(schema.batches.userId, userId)))
    .limit(1);
  return row ?? null;
}

export async function ownedVideo(userId: string, id: string) {
  if (!z.string().uuid().safeParse(id).success) return null;
  const [row] = await getDb()
    .select()
    .from(schema.videos)
    .where(and(eq(schema.videos.id, id), eq(schema.videos.userId, userId)))
    .limit(1);
  return row ?? null;
}

// ---- Validation schemas (mirror lib/studio/types.ts) ----

const num = z.number().finite();
const time = num.min(0).max(60 * 60);

export const lyricWordSchema = z.object({ text: z.string().max(80), start: time, end: time });
export const lyricLineSchema = z.object({
  text: z.string().max(600),
  start: time,
  end: time,
  words: z.array(lyricWordSchema).max(80),
});
export const lyricsSchema = z.array(lyricLineSchema).max(800);

const presetId = z.enum(CAPTION_PRESET_IDS);
const grade = z.enum(["none", "vivid", "punch", "warm", "cool", "bw", "bright", "faded", "subtle"]);
const frameFormat = z.enum(["portrait", "landscape", "photo", "square"]);
const caseMode = z.enum(["as-is", "upper", "lower"]);
const cssColor = z.string().max(40);
const pacing = z.enum(["smart", "steady", "energy"]);

export const clipSourceSchema = z.object({
  id: z.string().max(200),
  url: z.string().max(2048),
  durationSec: num.min(0).max(100000),
  width: num.optional(),
  height: num.optional(),
  thumbnailUrl: z.string().max(2048).optional(),
  kind: z.enum(["procedural", "stock", "upload", "local", "pack"]).optional(),
  name: z.string().max(200).optional(),
  packId: z.string().max(100).optional(),
  attribution: z.string().max(500).optional(),
});

const segment = z.object({ start: time, end: time });

export const captionStyleDefSchema = z.object({
  face: z.string().max(120),
  weight: num.min(100).max(1000),
  italic: z.boolean(),
  caseMode,
  size: num.min(0.1).max(5),
  tall: num.min(0.2).max(6),
  wide: num.min(0.2).max(4),
  shrinkLongLines: z.boolean(),
  letterSpacing: num.min(-1).max(2),
  lineHeight: num.min(0.5).max(3),
  fill: cssColor,
  outlineWeight: num.min(0).max(60),
  outlineColor: cssColor,
  shadowDistance: num.min(0).max(100),
  shadowSoftness: num.min(0).max(1),
  shadowColor: cssColor,
  glow: num.min(0).max(1),
  blur: num.min(0).max(1),
  appear: z.enum(["word", "build", "line"]),
  placement: z.enum(["fixed", "moving"]),
  lines: z.enum(["one", "stack"]),
  effect: z.string().max(40),
  box: z.object({ color: cssColor, radius: num.min(0).max(200), padding: num.min(0).max(200) }).nullable().optional(),
});

const captionChoice = z.union([
  z.object({ preset: presetId }),
  z.object({ custom: captionStyleDefSchema, savedFontId: z.string().max(100).optional() }),
]);

const colorAdjust = z.object({
  exposure: num.min(-1).max(1),
  contrast: num.min(-1).max(1),
  saturation: num.min(-1).max(1),
  hue: num.min(-180).max(180),
  warmth: num.min(-1).max(1),
  fade: num.min(0).max(1),
  grain: num.min(0).max(1),
  effects: z.object({ lightLeak: z.boolean(), duotone: z.boolean(), vhs: z.boolean(), rgbSplit: z.boolean(), sharpen: z.boolean() }),
});

const cutFx = z.enum(["flash", "punch", "shake", "zoom", "glow", "blur", "glitch", "dolly"]);

export const videoSpecSchema = z.object({
  version: z.literal(2),
  seed: z.number().int(),
  title: z.string().max(200).optional(),
  songId: z.string().max(100),
  audioUrl: z.string().max(2048),
  segment,
  cuts: z
    .array(
      z.object({
        start: time,
        end: time,
        clipId: z.string().max(200),
        clipOffset: num.min(0).max(100000),
        fx: cutFx.nullable().optional(),
      }),
    )
    .max(600),
  clips: z.array(clipSourceSchema).max(300),
  beats: z.array(time).max(4000).optional(),
  lyrics: z.array(lyricLineSchema).max(300),
  lyricsOn: z.boolean(),
  caption: captionChoice,
  lyricColor: cssColor.nullable(),
  caseOverride: caseMode.nullable(),
  reveal: z.enum(["line", "word", "single"]),
  textPosition: num.min(0).max(1),
  textSize: num.min(0.2).max(4),
  rtl: z.boolean().optional(),
  format: frameFormat,
  zoom: num.min(0.2).max(4),
  grade,
  color: colorAdjust,
  hook: z.object({ text: z.string().max(80), y: num.min(0).max(1).optional() }).nullable(),
  kept: z.boolean().optional(),
  pacingLabel: z.string().max(20).optional(),
});

const generationSchema = z.object({
  presets: z.array(presetId).max(CAPTION_PRESET_IDS.length),
  customStyles: z.array(captionStyleDefSchema).max(40),
  grades: z.array(grade).max(9),
  formats: z.array(frameFormat).max(4),
  hookMode: z.enum(["none", "some", "all"]),
  hookPool: z.array(z.string().max(80)).max(400).optional(),
  cutEvery: num.min(0.2).max(30),
  pacing,
  count: z.number().int().min(1).max(48),
  language: z.string().max(10).optional(),
});

export const batchSettingsSchema = z.object({
  version: z.literal(2),
  segment,
  footage: z
    .array(
      z.union([
        z.object({ type: z.literal("pack"), packId: z.string().max(100) }),
        z.object({ type: z.literal("own"), clipIds: z.array(z.string().max(200)).max(500) }),
      ]),
    )
    .max(6),
  clips: z.array(clipSourceSchema).max(800),
  generation: generationSchema,
  analysis: z
    .object({
      bpm: num.min(0).max(400),
      beats: z.array(time).max(4000),
      downbeats: z.array(time).max(2000),
      energy: z.array(num.min(0).max(1)).max(2000),
      lyrics: z.array(lyricLineSchema).max(300),
    })
    .optional(),
  songTitle: z.string().max(200).optional(),
});

export const glyphsSchema = z
  .record(z.string().max(16), z.string().max(400_000))
  .refine((g) => Object.keys(g).length <= 200, "Too many glyphs")
  .refine((g) => JSON.stringify(g).length <= 3_000_000, "Font is too large");

// ---- Simple fixed-window rate limiter (per server instance) ----
const buckets = new Map<string, { count: number; reset: number }>();

export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfter: number } {
  const now = Date.now();
  if (buckets.size > 5000) for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return { ok: true, retryAfter: 0 };
  }
  b.count++;
  return { ok: b.count <= limit, retryAfter: Math.ceil((b.reset - now) / 1000) };
}

export function clientIp(req: Request) {
  const fwd = req.headers.get("x-forwarded-for");
  return (fwd?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "unknown").trim();
}
