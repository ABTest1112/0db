import "server-only";
import path from "node:path";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rm, stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

// Free, zero-config file storage on the server's disk (used when BLOB_READ_WRITE_TOKEN is unset).
export const LOCAL_FILES_PREFIX = "/api/files/";
const ROOT = path.resolve(
  process.env.LOCAL_STORAGE_DIR ?? path.join(/*turbopackIgnore: true*/ process.cwd(), ".data", "uploads"),
);

function resolveSafe(pathname: string) {
  const full = path.resolve(ROOT, pathname);
  if (!full.startsWith(ROOT + path.sep)) throw new Error("Invalid path");
  return full;
}

export async function saveLocalFile(pathname: string, body: ReadableStream<Uint8Array>, maxBytes: number) {
  const full = resolveSafe(pathname);
  await mkdir(path.dirname(full), { recursive: true });
  let size = 0;
  const limited = Readable.fromWeb(body as never).on("data", (chunk: Buffer) => {
    size += chunk.length;
    if (size > maxBytes) limited.destroy(new Error("File too large"));
  });
  try {
    await pipeline(limited, createWriteStream(full));
  } catch (err) {
    await rm(full, { force: true });
    throw err;
  }
  return { url: LOCAL_FILES_PREFIX + pathname, size };
}

export async function deleteLocalFile(url: string) {
  if (!url.startsWith(LOCAL_FILES_PREFIX)) return;
  await rm(resolveSafe(decodeURIComponent(url.slice(LOCAL_FILES_PREFIX.length))), { force: true });
}

export async function openLocalFile(pathname: string, range: string | null) {
  const full = resolveSafe(pathname);
  const info = await stat(full).catch(() => null);
  if (!info?.isFile()) return null;
  const size = info.size;
  const m = range?.match(/^bytes=(\d*)-(\d*)$/);
  if (m && (m[1] || m[2])) {
    const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start > end || start >= size) return { size, status: 416 as const };
    return { size, start, end, status: 206 as const, stream: createReadStream(full, { start, end }) };
  }
  return { size, start: 0, end: size - 1, status: 200 as const, stream: createReadStream(full) };
}
