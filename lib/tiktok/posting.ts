import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";
import { tiktokApi, TikTokApiError } from "./client";

// Content Posting API — Upload (draft to the creator's inbox, scope video.upload):
// https://developers.tiktok.com/doc/content-posting-api-reference-upload-video
// Media transfer rules: https://developers.tiktok.com/docs/en/content-posting-api-media-transfer-guide

const MB = 1024 * 1024;
const SINGLE_CHUNK_MAX = 64 * MB;
// Regular chunk size for large files (allowed 5–64 MB); the final chunk absorbs the remainder (≤128 MB).
const CHUNK_SIZE = 10 * MB;
const MAX_CHUNKS = 1000;
const MAX_VIDEO_BYTES = 4 * 1024 * MB;

// PULL_FROM_URL needs the export domain / URL prefix verified in the TikTok developer portal.
export const pullFromUrlEnabled = () => process.env.TIKTOK_USE_PULL_FROM_URL === "true";

export type TikTokPublishStatus =
  | "PROCESSING_UPLOAD"
  | "PROCESSING_DOWNLOAD"
  | "SEND_TO_USER_INBOX"
  | "PUBLISH_COMPLETE"
  | "FAILED";

export class VideoSourceError extends Error {}

/** Only fetch exports from our own storage (Vercel Blob or this app's origin) to avoid SSRF. */
export function isAllowedVideoUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  if (host.endsWith(".blob.vercel-storage.com")) return true;
  try {
    return host === new URL(env.APP_URL).hostname.toLowerCase();
  } catch {
    return false;
  }
}

function mimeFor(url: string, headerType: string | null) {
  if (headerType && /^video\/(mp4|quicktime|webm)/.test(headerType)) return headerType.split(";")[0];
  const path = new URL(url).pathname.toLowerCase();
  if (path.endsWith(".webm")) return "video/webm";
  if (path.endsWith(".mov")) return "video/quicktime";
  return "video/mp4";
}

export function planChunks(size: number) {
  if (size <= 0) throw new VideoSourceError("The exported video is empty.");
  if (size > MAX_VIDEO_BYTES) throw new VideoSourceError("Video is larger than TikTok's 4 GB limit.");
  if (size <= SINGLE_CHUNK_MAX) return { chunkSize: size, totalChunkCount: 1 };
  const totalChunkCount = Math.floor(size / CHUNK_SIZE);
  if (totalChunkCount > MAX_CHUNKS) throw new VideoSourceError("Video has too many chunks for TikTok upload.");
  return { chunkSize: CHUNK_SIZE, totalChunkCount };
}

const initSchema = z.object({
  publish_id: z.string(),
  upload_url: z.string().optional(),
});

async function initInboxUpload(accessToken: string, sourceInfo: Record<string, unknown>) {
  return tiktokApi("/v2/post/publish/inbox/video/init/", accessToken, {
    method: "POST",
    body: { source_info: sourceInfo },
    schema: initSchema,
  });
}

async function putChunk(uploadUrl: string, bytes: Uint8Array, start: number, total: number, mime: string) {
  const end = start + bytes.byteLength - 1;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": mime,
        "Content-Range": `bytes ${start}-${end}/${total}`,
      },
      body: bytes as BodyInit,
      cache: "no-store",
    });
    // 206 = more chunks expected, 201 = upload complete.
    if (res.status === 201 || res.status === 206 || res.status === 200) return;
    if (res.status < 500) {
      throw new TikTokApiError(`upload_http_${res.status}`, `TikTok rejected the video upload (${res.status}).`, res.status);
    }
  }
  throw new TikTokApiError("upload_failed", "TikTok upload kept failing. Try again later.", 502);
}

async function fetchRange(url: string, start: number, end: number) {
  const res = await fetch(url, { headers: { Range: `bytes=${start}-${end}` }, cache: "no-store", redirect: "error" });
  if (res.status !== 206) throw new VideoSourceError(`Couldn't read the exported video (${res.status}).`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength !== end - start + 1) throw new VideoSourceError("Exported video download was truncated.");
  return bytes;
}

/**
 * Sends an exported video to the creator's TikTok inbox as a draft and returns the publish_id.
 * FILE_UPLOAD by default (server streams the Blob in chunks); PULL_FROM_URL when TIKTOK_USE_PULL_FROM_URL=true.
 */
export async function sendVideoToInbox(accessToken: string, videoUrl: string): Promise<string> {
  if (!isAllowedVideoUrl(videoUrl)) throw new VideoSourceError("Video URL isn't on an allowed storage host.");

  if (pullFromUrlEnabled()) {
    const { publish_id } = await initInboxUpload(accessToken, { source: "PULL_FROM_URL", video_url: videoUrl });
    return publish_id;
  }

  const head = await fetch(videoUrl, { method: "HEAD", cache: "no-store", redirect: "error" });
  const headSize = Number(head.headers.get("content-length") ?? 0);
  if (!head.ok) throw new VideoSourceError(`Couldn't reach the exported video (${head.status}).`);

  // Small videos (≤64 MB, i.e. almost every short) or unknown size: download once, upload from memory.
  if (!headSize || headSize <= SINGLE_CHUNK_MAX) {
    const res = await fetch(videoUrl, { cache: "no-store", redirect: "error" });
    if (!res.ok) throw new VideoSourceError(`Couldn't download the exported video (${res.status}).`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const size = bytes.byteLength;
    const { chunkSize, totalChunkCount } = planChunks(size);
    const init = await initInboxUpload(accessToken, {
      source: "FILE_UPLOAD",
      video_size: size,
      chunk_size: chunkSize,
      total_chunk_count: totalChunkCount,
    });
    if (!init.upload_url) throw new TikTokApiError("no_upload_url", "TikTok didn't return an upload URL.", 502);
    const mime = mimeFor(videoUrl, res.headers.get("content-type"));
    for (let i = 0; i < totalChunkCount; i++) {
      const start = i * chunkSize;
      const end = i === totalChunkCount - 1 ? size : start + chunkSize;
      await putChunk(init.upload_url, bytes.subarray(start, end), start, size, mime);
    }
    return init.publish_id;
  }

  // Large videos: stream chunk by chunk via HTTP Range requests so we never hold the whole file.
  const size = headSize;
  const { chunkSize, totalChunkCount } = planChunks(size);
  const init = await initInboxUpload(accessToken, {
    source: "FILE_UPLOAD",
    video_size: size,
    chunk_size: chunkSize,
    total_chunk_count: totalChunkCount,
  });
  if (!init.upload_url) throw new TikTokApiError("no_upload_url", "TikTok didn't return an upload URL.", 502);
  const mime = mimeFor(videoUrl, head.headers.get("content-type"));
  for (let i = 0; i < totalChunkCount; i++) {
    const start = i * chunkSize;
    const end = i === totalChunkCount - 1 ? size - 1 : start + chunkSize - 1;
    const bytes = await fetchRange(videoUrl, start, end);
    await putChunk(init.upload_url, bytes, start, size, mime);
  }
  return init.publish_id;
}

const statusSchema = z.object({
  status: z.string(),
  fail_reason: z.string().optional().nullable(),
});

export async function fetchPublishStatus(accessToken: string, publishId: string) {
  const data = await tiktokApi("/v2/post/publish/status/fetch/", accessToken, {
    method: "POST",
    body: { publish_id: publishId },
    schema: statusSchema,
  });
  return { status: data.status as TikTokPublishStatus, failReason: data.fail_reason ?? null };
}

const FRIENDLY: Record<string, string> = {
  spam_risk_too_many_pending_share:
    "TikTok allows 5 unposted drafts per 24h. Post or delete drafts in your TikTok inbox, then retry.",
  spam_risk_too_many_posts: "This account hit TikTok's daily API posting limit. Try again tomorrow.",
  spam_risk_user_banned_from_posting: "TikTok has blocked this account from posting.",
  access_token_invalid: "TikTok access expired. Reconnect the account.",
  scope_not_authorized: "Reconnect the account and allow video uploads.",
  url_ownership_unverified: "The export domain isn't verified in the TikTok developer portal (PULL_FROM_URL).",
  rate_limit_exceeded: "TikTok rate limit hit. Try again in a minute.",
  auth_removed: "The TikTok account removed access to 0dB.studio. Reconnect it.",
  file_format_check_failed: "TikTok couldn't read this video format.",
  duration_check_failed: "Video duration isn't accepted by TikTok.",
  frame_rate_check_failed: "Video frame rate isn't accepted by TikTok (23–60 fps).",
  picture_size_check_failed: "Video dimensions aren't accepted by TikTok.",
  video_pull_failed: "TikTok couldn't download the video. Try again.",
  internal: "TikTok had an internal error. Try again.",
};

export function friendlyTikTokError(codeOrReason: string, fallback?: string) {
  return FRIENDLY[codeOrReason] ?? fallback ?? `TikTok error: ${codeOrReason}`;
}
