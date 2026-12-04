import { Readable } from "node:stream";
import { openLocalFile } from "@/lib/storage/local";

const TYPES: Record<string, string> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  flac: "audio/flac",
  m4a: "audio/mp4",
  aac: "audio/aac",
  ogg: "audio/ogg",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  ttf: "font/ttf",
  otf: "font/otf",
  woff: "font/woff",
  woff2: "font/woff2",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

// Serves files saved by local storage, with Range support so <video>/<audio> can seek.
export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const pathname = path.map(decodeURIComponent).join("/");
  let file;
  try {
    file = await openLocalFile(pathname, req.headers.get("range"));
  } catch {
    return new Response("Bad path", { status: 400 });
  }
  if (!file) return new Response("Not found", { status: 404 });
  if (file.status === 416) {
    return new Response(null, { status: 416, headers: { "content-range": `bytes */${file.size}` } });
  }
  const ext = pathname.split(".").pop()?.toLowerCase() ?? "";
  const headers: Record<string, string> = {
    "content-type": TYPES[ext] ?? "application/octet-stream",
    "content-length": String(file.end - file.start + 1),
    "accept-ranges": "bytes",
    "cache-control": "public, max-age=31536000, immutable",
    "x-content-type-options": "nosniff",
    "access-control-allow-origin": "*",
  };
  if (file.status === 206) headers["content-range"] = `bytes ${file.start}-${file.end}/${file.size}`;
  return new Response(Readable.toWeb(file.stream) as ReadableStream, { status: file.status, headers });
}
