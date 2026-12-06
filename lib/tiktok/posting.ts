import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";
import { errorToken, type ManagerErrorCode } from "@/lib/manager/errors";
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

export class VideoSourceError extends Error {
  token: string;
  constructor(code: ManagerErrorCode, arg?: string | number) {
    super(arg === undefined ? code : `${code} (${arg})`);
    this.token = errorToken(code, arg);
  }
}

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
  if (size <= 0) throw new VideoSourceError("video_empty");
  if (size > MAX_VIDEO_BYTES) throw new VideoSourceError("video_too_large");
  if (size <= SINGLE_CHUNK_MAX) return { chunkSize: size, totalChunkCount: 1 };
  const totalChunkCount = Math.floor(size / CHUNK_SIZE);
  if (totalChunkCount > MAX_CHUNKS) throw new VideoSourceError("video_too_many_chunks");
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
  if (res.status !== 206) throw new VideoSourceError("video_read_failed", res.status);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength !== end - start + 1) throw new VideoSourceError("video_truncated");
  return bytes;
}

/**
 * Sends an exported video to the creator's TikTok inbox as a draft and returns the publish_id.
 * FILE_UPLOAD by default (server streams the Blob in chunks); PULL_FROM_URL when TIKTOK_USE_PULL_FROM_URL=true.
 */
export async function sendVideoToInbox(accessToken: string, videoUrl: string): Promise<string> {
  if (!isAllowedVideoUrl(videoUrl)) throw new VideoSourceError("video_host");

  if (pullFromUrlEnabled()) {
    const { publish_id } = await initInboxUpload(accessToken, { source: "PULL_FROM_URL", video_url: videoUrl });
    return publish_id;
  }

  const head = await fetch(videoUrl, { method: "HEAD", cache: "no-store", redirect: "error" });
  const headSize = Number(head.headers.get("content-length") ?? 0);
  if (!head.ok) throw new VideoSourceError("video_unreachable", head.status);

  // Small videos (≤64 MB, i.e. almost every short) or unknown size: download once, upload from memory.
  if (!headSize || headSize <= SINGLE_CHUNK_MAX) {
    const res = await fetch(videoUrl, { cache: "no-store", redirect: "error" });
    if (!res.ok) throw new VideoSourceError("video_download_failed", res.status);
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

// TikTok error codes / fail reasons with a dedicated message in the "manager" namespace (errors.*).
const KNOWN = new Set<string>([
  "spam_risk_too_many_pending_share",
  "spam_risk_too_many_posts",
  "spam_risk_user_banned_from_posting",
  "access_token_invalid",
  "scope_not_authorized",
  "url_ownership_unverified",
  "rate_limit_exceeded",
  "auth_removed",
  "file_format_check_failed",
  "duration_check_failed",
  "frame_rate_check_failed",
  "picture_size_check_failed",
  "video_pull_failed",
  "internal",
  "upload_failed",
  "no_upload_url",
]);

/** Translatable error token for a TikTok error code or publish fail_reason. */
export function tiktokErrorToken(codeOrReason: string): string {
  if (KNOWN.has(codeOrReason)) return errorToken(codeOrReason as ManagerErrorCode);
  const http = /^upload_http_(\d+)$/.exec(codeOrReason);
  if (http) return errorToken("upload_rejected", http[1]);
  return errorToken("tiktok_error", codeOrReason.replace(/[^\w.-]/g, "").slice(0, 60));
}
