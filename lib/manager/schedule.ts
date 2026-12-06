import "server-only";
import { and, asc, eq, gte, inArray, isNotNull, ne } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { toVideoRef, videoRefColumns } from "./queries";
import type { ManagerErrorCode } from "./errors";
import { addDays, dateKeyInTz, nextFreeSlots, slotRef, zonedTimeToUtc } from "./time";
import type { SchedulePreview, VideoRef } from "./types";

const { scheduledPosts: posts, videos, batches, songs } = schema;

export class ScheduleError extends Error {
  constructor(
    public code: ManagerErrorCode,
    public status = 400,
  ) {
    super(code);
  }
}

type AccountLike = { id: string; postTime: string; timezone: string };

function shuffleInPlace<T>(arr: T[]) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Local days (account timezone) that already have a non-failed post, from yesterday onward. */
async function occupiedDays(userId: string, account: AccountLike, now: Date) {
  const since = zonedTimeToUtc(addDays(dateKeyInTz(now, account.timezone), -1), "00:00", account.timezone);
  const rows = await getDb()
    .select({ scheduledFor: posts.scheduledFor })
    .from(posts)
    .where(
      and(
        eq(posts.userId, userId),
        eq(posts.accountId, account.id),
        ne(posts.status, "failed"),
        gte(posts.scheduledFor, since),
      ),
    );
  return new Set(rows.map((r) => dateKeyInTz(r.scheduledFor, account.timezone)));
}

function videoQuery() {
  return getDb()
    .select(videoRefColumns)
    .from(videos)
    .innerJoin(batches, eq(batches.id, videos.batchId))
    .innerJoin(songs, eq(songs.id, batches.songId));
}

async function candidateVideos(opts: {
  userId: string;
  accountId: string;
  batchId?: string;
  videoIds?: string[];
  shuffle?: boolean;
  excludeVideoIds?: string[];
}): Promise<VideoRef[]> {
  const { userId } = opts;
  if (opts.videoIds?.length) {
    const ids = [...new Set(opts.videoIds)];
    const rows = await videoQuery().where(
      and(eq(videos.userId, userId), inArray(videos.id, ids), isNotNull(videos.exportUrl)),
    );
    if (rows.length !== ids.length) {
      throw new ScheduleError("videos_missing");
    }
    const byId = new Map(rows.map((r) => [r.id, toVideoRef(r)]));
    return ids.map((id) => byId.get(id)!);
  }

  if (!opts.batchId) throw new ScheduleError("pick_videos");
  const [batch] = await getDb()
    .select({ id: batches.id })
    .from(batches)
    .where(and(eq(batches.id, opts.batchId), eq(batches.userId, userId)))
    .limit(1);
  if (!batch) throw new ScheduleError("batch_not_found", 404);

  const rows = await videoQuery()
    .where(and(eq(videos.userId, userId), eq(videos.batchId, batch.id), isNotNull(videos.exportUrl)))
    .orderBy(asc(videos.createdAt));

  // Distinct videos that this account hasn't already been sent / scheduled.
  const used = await getDb()
    .select({ videoId: posts.videoId })
    .from(posts)
    .where(and(eq(posts.userId, userId), eq(posts.accountId, opts.accountId), ne(posts.status, "failed")));
  const usedIds = new Set(used.map((u) => u.videoId));
  const fresh = rows.filter((r) => !usedIds.has(r.id)).map(toVideoRef);
  if (opts.shuffle) shuffleInPlace(fresh);

  // Prefer videos not already planned for another account in the same multi-account flow.
  const exclude = new Set(opts.excludeVideoIds ?? []);
  return [...fresh.filter((r) => !exclude.has(r.id)), ...fresh.filter((r) => exclude.has(r.id))];
}

export async function planSchedule(opts: {
  userId: string;
  account: AccountLike;
  batchId?: string;
  videoIds?: string[];
  days: number;
  startDate?: string;
  shuffle?: boolean;
  excludeVideoIds?: string[];
  now: Date;
}): Promise<SchedulePreview & { slots: { at: Date; videoId: string }[] }> {
  const { account, now } = opts;
  const candidates = await candidateVideos({ ...opts, accountId: account.id });
  const want = Math.min(opts.days, candidates.length);
  const slots = want
    ? nextFreeSlots({
        postTime: account.postTime,
        timezone: account.timezone,
        count: want,
        now,
        startDate: opts.startDate,
        occupied: await occupiedDays(opts.userId, account, now),
      })
    : [];

  const items = slots.map((s, i) => ({
    date: s.date,
    slot: slotRef(s.at, account.timezone, now),
    at: s.at.toISOString(),
    video: candidates[i],
  }));
  return {
    accountId: account.id,
    items,
    requested: opts.days,
    slots: slots.map((s, i) => ({ at: s.at, videoId: candidates[i].id })),
  };
}

export async function commitSchedule(userId: string, accountId: string, slots: { at: Date; videoId: string }[]) {
  if (!slots.length) return [];
  return getDb()
    .insert(posts)
    .values(slots.map((s) => ({ userId, accountId, videoId: s.videoId, scheduledFor: s.at, status: "scheduled" })))
    .returning({ id: posts.id });
}
