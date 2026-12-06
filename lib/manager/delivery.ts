import "server-only";
import { and, desc, eq, gte, inArray, isNotNull, isNull, like } from "drizzle-orm";
import { jsonError } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import type { TikTokAccount, User } from "@/lib/db/schema";
import { features } from "@/lib/env";
import { dictionaryFor } from "@/lib/i18n/messages";
import { getPlan } from "@/lib/plans";
import { ReconnectRequiredError, TikTokApiError, needsReconnect, withAccessToken } from "@/lib/tiktok/client";
import { TikTokOAuthError } from "@/lib/tiktok/oauth";
import { fetchPublishStatus, tiktokErrorToken, sendVideoToInbox, VideoSourceError } from "@/lib/tiktok/posting";
import { errorToken, localizeError, parseErrorToken, type ManagerErrorCode } from "./errors";
import type { PostStatus } from "./types";

const t = schema.scheduledPosts;
const EN_ERRORS = dictionaryFor("en").manager.errors;

/** JSON error with an English message plus a token the UI translates. Accepts a code or an "@code:arg" token. */
export function managerError(codeOrToken: ManagerErrorCode | string, status = 400, extra?: Record<string, unknown>) {
  const token = codeOrToken.startsWith("@") ? codeOrToken : errorToken(codeOrToken as ManagerErrorCode);
  return jsonError(localizeError(token, EN_ERRORS), status, { token, code: parseErrorToken(token)?.code, ...extra });
}

/** Auth + plan gate for Manager APIs. Returns a Response to send back on failure. */
export async function managerUser(): Promise<User | Response> {
  if (!features.db) return managerError("db_not_configured", 503, { notConfigured: true });
  const user = await requireUser();
  if (!getPlan(user.plan).manager) {
    return managerError("upgrade_required", 403, { upgrade: true });
  }
  return user;
}

export async function ownedAccount(userId: string, accountId: string): Promise<TikTokAccount | null> {
  const [row] = await getDb()
    .select()
    .from(schema.tiktokAccounts)
    .where(and(eq(schema.tiktokAccounts.id, accountId), eq(schema.tiktokAccounts.userId, userId)))
    .limit(1);
  return row ?? null;
}

// No updatedAt column: an in-flight upload stamps its start time in `error` so stale claims can be detected.
const SENDING_MARK = "__sending_since:";
const STALE_SENDING_MS = 20 * 60_000;

export function publicError(status: string, error: string | null) {
  if (status === "sending" || !error || error.startsWith(SENDING_MARK)) return null;
  return error;
}

/** Stored as the post's error: a translatable "@code[:arg]" token. */
export function errorMessage(err: unknown): string {
  if (err instanceof ReconnectRequiredError) return errorToken("reconnect_required");
  if (err instanceof VideoSourceError) return err.token;
  if (err instanceof TikTokApiError) return tiktokErrorToken(err.code);
  if (err instanceof TikTokOAuthError) return tiktokErrorToken(err.code);
  console.error("[manager] delivery error", err);
  return errorToken("send_failed");
}

/** Atomically moves a post into `sending` (single UPDATE … WHERE status IN …; no transactions needed). */
export async function claimPost(postId: string, from: PostStatus[]) {
  const [row] = await getDb()
    .update(t)
    .set({ status: "sending", publishId: null, error: `${SENDING_MARK}${new Date().toISOString()}` })
    .where(and(eq(t.id, postId), inArray(t.status, from)))
    .returning();
  return row ?? null;
}

export async function createSendingPost(userId: string, accountId: string, videoId: string) {
  const [row] = await getDb()
    .insert(t)
    .values({
      userId,
      accountId,
      videoId,
      scheduledFor: new Date(),
      status: "sending",
      error: `${SENDING_MARK}${new Date().toISOString()}`,
    })
    .returning();
  return row;
}

export type DeliveryResult = { ok: true; publishId: string } | { ok: false; error: string };

/** Uploads a claimed (`sending`) post to the account's TikTok inbox and records the outcome. */
export async function deliverPost(
  post: { id: string; userId: string; videoId: string },
  account: TikTokAccount,
): Promise<DeliveryResult> {
  const db = getDb();
  try {
    if (needsReconnect(account)) throw new ReconnectRequiredError();
    const [video] = await db
      .select({ exportUrl: schema.videos.exportUrl })
      .from(schema.videos)
      .where(and(eq(schema.videos.id, post.videoId), eq(schema.videos.userId, post.userId)))
      .limit(1);
    if (!video?.exportUrl) throw new VideoSourceError("export_first");
    const exportUrl = video.exportUrl;
    const publishId = await withAccessToken(account, (token) => sendVideoToInbox(token, exportUrl));
    await db.update(t).set({ status: "in_inbox", publishId, error: null }).where(eq(t.id, post.id));
    return { ok: true, publishId };
  } catch (err) {
    const error = errorMessage(err);
    await db.update(t).set({ status: "failed", error }).where(eq(t.id, post.id));
    return { ok: false, error };
  }
}

/** Fails uploads that were claimed but never finished (crashed/timed-out function). */
export async function failStaleSending(userId?: string) {
  const db = getDb();
  const rows = await db
    .select({ id: t.id, error: t.error })
    .from(t)
    .where(
      and(
        eq(t.status, "sending"),
        isNull(t.publishId),
        like(t.error, `${SENDING_MARK}%`),
        userId ? eq(t.userId, userId) : undefined,
      ),
    )
    .limit(200);
  const cutoff = Date.now() - STALE_SENDING_MS;
  let failed = 0;
  for (const row of rows) {
    const since = Date.parse(row.error!.slice(SENDING_MARK.length));
    if (Number.isFinite(since) && since > cutoff) continue;
    await db
      .update(t)
      .set({ status: "failed", error: errorToken("interrupted") })
      .where(and(eq(t.id, row.id), eq(t.status, "sending"), isNull(t.publishId)));
    failed++;
  }
  return failed;
}

/** Polls TikTok for posts that have a publish_id and aren't final yet. Sequential, per-post try/catch. */
export async function pollInFlight(opts: { userId?: string; limit?: number; deadline?: number } = {}) {
  const db = getDb();
  const rows = await db
    .select()
    .from(t)
    .where(
      and(
        inArray(t.status, ["sending", "in_inbox"]),
        isNotNull(t.publishId),
        // Drafts nobody posted within a month aren't worth polling anymore.
        gte(t.scheduledFor, new Date(Date.now() - 30 * 86_400_000)),
        opts.userId ? eq(t.userId, opts.userId) : undefined,
      ),
    )
    .orderBy(desc(t.scheduledFor))
    .limit(opts.limit ?? 100);

  const accounts = new Map<string, TikTokAccount | null>();
  let updated = 0;
  let errors = 0;
  for (const post of rows) {
    if (opts.deadline && Date.now() > opts.deadline) break;
    try {
      if (!accounts.has(post.accountId)) {
        const [acc] = await db
          .select()
          .from(schema.tiktokAccounts)
          .where(eq(schema.tiktokAccounts.id, post.accountId))
          .limit(1);
        accounts.set(post.accountId, acc ?? null);
      }
      const account = accounts.get(post.accountId);
      if (!account || needsReconnect(account)) continue;
      const publishId = post.publishId!;
      const res = await withAccessToken(account, (token) => fetchPublishStatus(token, publishId));
      let next: { status: PostStatus; error: string | null } | null = null;
      if (res.status === "PUBLISH_COMPLETE") next = { status: "posted", error: null };
      else if (res.status === "SEND_TO_USER_INBOX") next = { status: "in_inbox", error: null };
      else if (res.status === "FAILED") {
        next = { status: "failed", error: tiktokErrorToken(res.failReason ?? "internal") };
      }
      if (next && (next.status !== post.status || next.error !== post.error)) {
        await db.update(t).set(next).where(eq(t.id, post.id));
        updated++;
      }
    } catch (err) {
      errors++;
      if (err instanceof TikTokApiError && err.code === "invalid_publish_id") {
        await db.update(t).set({ status: "failed", error: errorToken("lost_upload") }).where(eq(t.id, post.id));
        updated++;
      } else if (err instanceof ReconnectRequiredError) {
        accounts.set(post.accountId, null);
      } else {
        console.error("[manager] status poll failed", post.id, err);
      }
    }
  }
  return { checked: rows.length, updated, errors };
}
