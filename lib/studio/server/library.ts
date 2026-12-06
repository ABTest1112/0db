import "server-only";
import { connection } from "next/server";
import { redirect, unstable_rethrow } from "next/navigation";
import { and, asc, count, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { User } from "@/lib/db/schema";
import { features } from "@/lib/env";
import { getCurrentUser } from "@/lib/auth/session";
import { getPlan } from "@/lib/plans";
import { getExportUsage } from "@/lib/usage";
import { storageUsed } from "@/lib/studio/server/common";
import type { VideoSpec } from "@/lib/studio/types";
import type { ExportItem, MediaLibrary, ProjectItem } from "@/components/studio/library";

const DAY = 86_400_000;
export const EXPORT_TTL_DAYS = 7;

// Signed-in user for app pages. Without a database there are no accounts: returns null (pages fall back to this browser).
export async function getAppUser(returnTo: string): Promise<User | null> {
  await connection();
  if (!features.db) return null;
  let user: User | null = null;
  try {
    user = await getCurrentUser();
  } catch (err) {
    unstable_rethrow(err);
    console.error("Couldn't load the current user", err);
  }
  if (!user) redirect(`/auth/login?redirect=${encodeURIComponent(returnTo)}`);
  return user;
}

// Never throws: a broken query shows an empty state instead of an error page.
export async function safely<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    unstable_rethrow(err);
    console.error("Library query failed", err);
    return fallback;
  }
}

export async function listProjects(userId: string, limit?: number): Promise<ProjectItem[]> {
  const db = getDb();
  const q = db
    .select({
      id: schema.batches.id,
      name: schema.batches.name,
      createdAt: schema.batches.createdAt,
      songTitle: schema.songs.title,
    })
    .from(schema.batches)
    .leftJoin(schema.songs, eq(schema.songs.id, schema.batches.songId))
    .where(eq(schema.batches.userId, userId))
    .orderBy(desc(schema.batches.createdAt));
  const batches = limit ? await q.limit(limit) : await q;
  const ids = batches.map((b) => b.id);
  const videos = ids.length
    ? await db
        .select({ batchId: schema.videos.batchId, spec: schema.videos.spec })
        .from(schema.videos)
        .where(and(eq(schema.videos.userId, userId), inArray(schema.videos.batchId, ids)))
        .orderBy(asc(schema.videos.createdAt), asc(schema.videos.id))
    : [];
  const first = new Map<string, VideoSpec>();
  const counts = new Map<string, number>();
  for (const v of videos) {
    if (!first.has(v.batchId)) first.set(v.batchId, v.spec as VideoSpec);
    counts.set(v.batchId, (counts.get(v.batchId) ?? 0) + 1);
  }
  return batches.map((b) => ({
    id: b.id,
    name: b.name,
    songTitle: b.songTitle ?? "",
    createdAt: b.createdAt.toISOString(),
    videoCount: counts.get(b.id) ?? 0,
    firstSpec: first.get(b.id) ?? null,
    local: false,
  }));
}

function fileName(url: string) {
  const last = url.split("?")[0].split("/").pop() ?? "";
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

export async function getMediaLibrary(user: User): Promise<MediaLibrary> {
  const db = getDb();
  const plan = getPlan(user.plan);
  const [songs, clips, fonts, used] = await Promise.all([
    db
      .select({
        id: schema.songs.id,
        title: schema.songs.title,
        durationSec: schema.songs.durationSec,
        sizeBytes: schema.songs.sizeBytes,
        createdAt: schema.songs.createdAt,
      })
      .from(schema.songs)
      .where(eq(schema.songs.userId, user.id))
      .orderBy(desc(schema.songs.createdAt)),
    db
      .select({
        id: schema.clips.id,
        url: schema.clips.url,
        thumbnailUrl: schema.clips.thumbnailUrl,
        durationSec: schema.clips.durationSec,
        sizeBytes: schema.clips.sizeBytes,
        createdAt: schema.clips.createdAt,
      })
      .from(schema.clips)
      .where(eq(schema.clips.userId, user.id))
      .orderBy(desc(schema.clips.createdAt)),
    db
      .select({
        id: schema.fonts.id,
        name: schema.fonts.name,
        fileUrl: schema.fonts.fileUrl,
        hasGlyphs: sql<boolean>`${schema.fonts.glyphs} is not null`,
        createdAt: schema.fonts.createdAt,
      })
      .from(schema.fonts)
      .where(eq(schema.fonts.userId, user.id))
      .orderBy(desc(schema.fonts.createdAt)),
    storageUsed(user.id),
  ]);
  return {
    songs: songs.map((s) => ({ ...s, createdAt: s.createdAt.toISOString(), local: false })),
    clips: clips.map((c) => ({
      id: c.id,
      name: fileName(c.url),
      durationSec: c.durationSec,
      sizeBytes: c.sizeBytes,
      createdAt: c.createdAt.toISOString(),
      thumbnailUrl: c.thumbnailUrl,
      local: false,
    })),
    fonts: fonts.map((f) => ({
      id: f.id,
      name: f.name,
      kind: f.fileUrl ? "file" : f.hasGlyphs ? "drawn" : "style",
      createdAt: f.createdAt.toISOString(),
    })),
    storage: { usedBytes: used, limitBytes: plan.storageGb * 1024 ** 3 },
    songsStored: { used: songs.length, limit: plan.songsStored },
  };
}

// Exports from the last 7 days that still point at a saved video, newest first, one row per video.
export async function listRecentExports(userId: string, limit?: number): Promise<ExportItem[]> {
  const db = getDb();
  const now = Date.now();
  const rows = await db
    .select({
      id: schema.exportsLog.id,
      createdAt: schema.exportsLog.createdAt,
      videoId: schema.videos.id,
      batchId: schema.videos.batchId,
      spec: schema.videos.spec,
      exportUrl: schema.videos.exportUrl,
      batchName: schema.batches.name,
    })
    .from(schema.exportsLog)
    .innerJoin(schema.videos, eq(schema.videos.id, schema.exportsLog.videoId))
    .leftJoin(schema.batches, eq(schema.batches.id, schema.videos.batchId))
    .where(and(eq(schema.exportsLog.userId, userId), gte(schema.exportsLog.createdAt, new Date(now - EXPORT_TTL_DAYS * DAY))))
    .orderBy(desc(schema.exportsLog.createdAt));

  const seen = new Set<string>();
  const latest: typeof rows = [];
  for (const r of rows) {
    if (seen.has(r.videoId)) continue;
    seen.add(r.videoId);
    latest.push(r);
    if (limit && latest.length >= limit) break;
  }

  const batchIds = [...new Set(latest.map((r) => r.batchId))];
  const order = batchIds.length
    ? await db
        .select({ id: schema.videos.id, batchId: schema.videos.batchId })
        .from(schema.videos)
        .where(and(eq(schema.videos.userId, userId), inArray(schema.videos.batchId, batchIds)))
        .orderBy(asc(schema.videos.createdAt), asc(schema.videos.id))
    : [];
  const position = new Map<string, number>();
  const perBatch = new Map<string, number>();
  for (const v of order) {
    const n = (perBatch.get(v.batchId) ?? 0) + 1;
    perBatch.set(v.batchId, n);
    position.set(v.id, n);
  }

  return latest.map((r) => {
    const spec = r.spec as VideoSpec;
    const left = r.createdAt.getTime() + EXPORT_TTL_DAYS * DAY - now;
    return {
      id: r.id,
      videoId: r.videoId,
      batchId: r.batchId,
      title: spec?.title || r.batchName || "",
      version: position.get(r.videoId) ?? null,
      spec,
      url: r.exportUrl,
      createdAt: r.createdAt.toISOString(),
      daysLeft: Math.max(0, Math.floor(left / DAY)),
    };
  });
}

export async function getDashboard(user: User) {
  const db = getDb();
  const plan = getPlan(user.plan);
  const d = new Date();
  const startOfDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const [projects, exports, usage, [today], accounts] = await Promise.all([
    listProjects(user.id, 8),
    listRecentExports(user.id, 4),
    getExportUsage(user),
    db
      .select({ n: count() })
      .from(schema.exportsLog)
      .where(and(eq(schema.exportsLog.userId, user.id), gte(schema.exportsLog.createdAt, startOfDay))),
    db
      .select({ username: schema.tiktokAccounts.username })
      .from(schema.tiktokAccounts)
      .where(eq(schema.tiktokAccounts.userId, user.id))
      .orderBy(asc(schema.tiktokAccounts.createdAt)),
  ]);
  return {
    plan: plan.id,
    projects,
    exports,
    usage,
    exportsToday: Number(today?.n ?? 0),
    // Monthly allowance spread over a month, e.g. 60 → 2 a day.
    dailyGoal: plan.exportsPerMonth > 0 ? Math.max(1, Math.round(plan.exportsPerMonth / 30)) : 0,
    tiktok: { usernames: accounts.map((a) => a.username), limit: plan.tiktokAccounts },
  };
}

export type DashboardData = Awaited<ReturnType<typeof getDashboard>>;
