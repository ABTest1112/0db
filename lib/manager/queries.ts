import "server-only";
import { and, asc, count, desc, eq, gte, inArray, isNotNull, lt } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { presetLabel } from "@/lib/studio/captions/presets";
import type { FrameFormat, VideoSpec } from "@/lib/studio/types";
import { needsReconnect } from "@/lib/tiktok/client";
import { publicError } from "./delivery";
import {
  addDays,
  dateKeyInTz,
  dayOfMonth,
  startOfWeek,
  slotRef,
  timeInTz,
  zonedTimeToUtc,
  DATE_KEY_RE,
} from "./time";
import type {
  AccountSummary,
  DayView,
  LibraryBatch,
  LibraryVideo,
  PostStatus,
  PostView,
  VideoRef,
  WeekView,
} from "./types";

const { tiktokAccounts: acc, scheduledPosts: posts, videos, batches, songs } = schema;

// Never select tokens for anything that can reach the client.
export const safeAccountColumns = {
  id: acc.id,
  username: acc.username,
  displayName: acc.displayName,
  avatarUrl: acc.avatarUrl,
  postTime: acc.postTime,
  timezone: acc.timezone,
  active: acc.active,
  refreshTokenExpiresAt: acc.refreshTokenExpiresAt,
};

export const videoRefColumns = {
  id: videos.id,
  batchId: videos.batchId,
  batchName: batches.name,
  songTitle: songs.title,
  exportUrl: videos.exportUrl,
  spec: videos.spec,
};

export type VideoRow = {
  id: string;
  batchId: string;
  batchName: string;
  songTitle: string;
  exportUrl: string | null;
  spec: unknown;
};

const FORMATS: readonly FrameFormat[] = ["portrait", "landscape", "photo", "square"];

// Only the few spec fields the posters need go to the client (specs carry cuts, lyrics, clips…).
export function toVideoRef({ spec: raw, ...row }: VideoRow): VideoRef {
  const spec = (raw && typeof raw === "object" ? raw : {}) as Partial<VideoSpec>;
  let styleLabel: string | null = null;
  if (spec.caption && "preset" in spec.caption) {
    try {
      styleLabel = presetLabel(spec.caption);
    } catch {
      // Older specs may reference presets that no longer exist.
    }
  }
  return {
    ...row,
    title: typeof spec.title === "string" && spec.title.trim() ? spec.title : null,
    styleLabel,
    format: spec.format && FORMATS.includes(spec.format) ? spec.format : null,
  };
}

export async function listAccountSummaries(userId: string, now: Date): Promise<AccountSummary[]> {
  const db = getDb();
  const accounts = await db
    .select(safeAccountColumns)
    .from(acc)
    .where(eq(acc.userId, userId))
    .orderBy(asc(acc.createdAt));
  if (!accounts.length) return [];

  const recent = await db
    .select({ accountId: posts.accountId, status: posts.status, scheduledFor: posts.scheduledFor })
    .from(posts)
    .where(
      and(
        eq(posts.userId, userId),
        inArray(posts.status, ["scheduled", "in_inbox", "failed"]),
        gte(posts.scheduledFor, new Date(now.getTime() - 14 * 86_400_000)),
      ),
    );

  const weekAgo = now.getTime() - 7 * 86_400_000;
  return accounts.map((a) => {
    const mine = recent.filter((p) => p.accountId === a.id);
    const scheduled = mine.filter((p) => p.status === "scheduled");
    const inbox = mine.filter((p) => p.status === "in_inbox").length;
    const failed = mine.filter((p) => p.status === "failed" && p.scheduledFor.getTime() >= weekAgo).length;
    const next = scheduled.reduce<Date | null>(
      (min, p) => (!min || p.scheduledFor < min ? p.scheduledFor : min),
      null,
    );
    const reconnect = needsReconnect(a, now);

    let pill: AccountSummary["pill"];
    if (reconnect) pill = { kind: "reconnect", count: 0 };
    else if (!a.active) pill = { kind: "paused", count: 0 };
    else if (inbox > 0) pill = { kind: "drafts", count: inbox };
    else if (failed > 0) pill = { kind: "failed", count: failed };
    else if (scheduled.length > 0) pill = { kind: "live", count: scheduled.length };
    else pill = { kind: "idle", count: 0 };

    return {
      id: a.id,
      username: a.username,
      displayName: a.displayName,
      avatarUrl: a.avatarUrl,
      postTime: a.postTime,
      timezone: a.timezone,
      active: a.active,
      needsReconnect: reconnect,
      pill,
      nextPost: next ? slotRef(next, a.timezone, now) : null,
      counts: { scheduled: scheduled.length, inbox, failed },
    };
  });
}

export async function getWeekView(
  userId: string,
  account: { id: string; timezone: string; postTime: string },
  weekKey: string | undefined,
  now: Date,
): Promise<WeekView> {
  const tz = account.timezone;
  const today = dateKeyInTz(now, tz);
  const weekStart = startOfWeek(weekKey && DATE_KEY_RE.test(weekKey) ? weekKey : today);
  const from = zonedTimeToUtc(weekStart, "00:00", tz);
  const to = zonedTimeToUtc(addDays(weekStart, 7), "00:00", tz);

  const rows = await getDb()
    .select({
      id: posts.id,
      status: posts.status,
      scheduledFor: posts.scheduledFor,
      error: posts.error,
      video: videoRefColumns,
    })
    .from(posts)
    .innerJoin(videos, eq(videos.id, posts.videoId))
    .innerJoin(batches, eq(batches.id, videos.batchId))
    .innerJoin(songs, eq(songs.id, batches.songId))
    .where(
      and(
        eq(posts.userId, userId),
        eq(posts.accountId, account.id),
        gte(posts.scheduledFor, from),
        lt(posts.scheduledFor, to),
      ),
    )
    .orderBy(asc(posts.scheduledFor));

  const days: DayView[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekStart, i);
    return {
      date,
      dayOfMonth: dayOfMonth(date),
      isToday: date === today,
      isPast: date < today,
      slotTime: account.postTime,
      posts: [],
    };
  });
  for (const r of rows) {
    const key = dateKeyInTz(r.scheduledFor, tz);
    const day = days.find((d) => d.date === key);
    if (!day) continue;
    day.posts.push(toPostView(r, tz));
  }

  return {
    accountId: account.id,
    timezone: tz,
    today,
    weekStart,
    isCurrentWeek: weekStart === startOfWeek(today),
    prevWeek: addDays(weekStart, -7),
    nextWeek: addDays(weekStart, 7),
    days,
  };
}

export function toPostView(
  r: { id: string; status: string; scheduledFor: Date; error: string | null; video: VideoRow },
  tz: string,
): PostView {
  return {
    id: r.id,
    status: r.status as PostStatus,
    scheduledFor: r.scheduledFor.toISOString(),
    time: timeInTz(r.scheduledFor, tz),
    error: publicError(r.status, r.error),
    video: toVideoRef(r.video),
  };
}

export async function getLibrary(userId: string): Promise<{ batches: LibraryBatch[]; videos: LibraryVideo[] }> {
  const db = getDb();
  const batchRows = await db
    .select({
      id: batches.id,
      name: batches.name,
      songTitle: songs.title,
      total: count(videos.id),
      exported: count(videos.exportUrl),
    })
    .from(batches)
    .innerJoin(songs, eq(songs.id, batches.songId))
    .leftJoin(videos, eq(videos.batchId, batches.id))
    .where(eq(batches.userId, userId))
    .groupBy(batches.id, batches.name, songs.title, batches.createdAt)
    .orderBy(desc(batches.createdAt))
    .limit(100);

  const videoRows = await db
    .select(videoRefColumns)
    .from(videos)
    .innerJoin(batches, eq(batches.id, videos.batchId))
    .innerJoin(songs, eq(songs.id, batches.songId))
    .where(and(eq(videos.userId, userId), isNotNull(videos.exportUrl)))
    .orderBy(desc(videos.exportedAt))
    .limit(300);

  return {
    batches: batchRows.map((b) => ({ ...b, total: Number(b.total), exported: Number(b.exported) })),
    videos: videoRows
      .map(toVideoRef)
      .filter((v): v is LibraryVideo => Boolean(v.exportUrl)),
  };
}
