import { NextResponse } from "next/server";
import { NotConfiguredError } from "@/lib/api";
import { env, features } from "@/lib/env";
import { getCurrentUser } from "@/lib/auth/session";
import { groupWords, type TimedSegment, type TimedWord } from "@/lib/studio/lyrics";
import { clientIp, HttpError, rateLimit, route } from "@/lib/studio/server/common";

export const maxDuration = 60;

const MAX_BYTES = 24 * 1024 * 1024;

type WhisperResponse = {
  language?: string;
  duration?: number;
  text?: string;
  words?: { word: string; start: number; end: number }[];
  segments?: { start: number; end: number; text: string }[];
};

// Receives a short 16 kHz mono WAV of the selected part and returns timed lyric lines
// relative to the start of that audio.
export const POST = route(async (req: Request) => {
  if (!features.transcription) throw new NotConfiguredError("Lyric transcription", ["GROQ_API_KEY or OPENAI_API_KEY"]);
  const user = await getCurrentUser().catch(() => null);
  const rl = user
    ? rateLimit(`transcribe:u:${user.id}`, 30, 60 * 60_000)
    : rateLimit(`transcribe:ip:${clientIp(req)}`, 6, 60 * 60_000);
  if (!rl.ok) {
    throw new HttpError(429, user ? "Too many transcriptions. Try again later." : "Guest transcription limit reached. Sign in for more.", {
      retryAfter: rl.retryAfter,
    });
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Attach the audio as `file`.");
  if (file.size === 0 || file.size > MAX_BYTES) throw new HttpError(413, "Audio clip is too large to transcribe.");
  if (file.type && !file.type.startsWith("audio/")) throw new HttpError(415, "Only audio can be transcribed.");

  // Groq (free tier) is preferred; both speak the same OpenAI-compatible API.
  const groq = Boolean(env.GROQ_API_KEY);
  const body = new FormData();
  body.append("file", file, file.name || "clip.wav");
  body.append("model", groq ? "whisper-large-v3-turbo" : "whisper-1");
  body.append("response_format", "verbose_json");
  body.append("timestamp_granularities[]", "word");
  body.append("timestamp_granularities[]", "segment");

  const endpoint = groq
    ? "https://api.groq.com/openai/v1/audio/transcriptions"
    : "https://api.openai.com/v1/audio/transcriptions";
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${groq ? env.GROQ_API_KEY : env.OPENAI_API_KEY}` },
    body,
    signal: AbortSignal.timeout(55_000),
  });
  if (!res.ok) {
    console.error("transcription failed", res.status, await res.text().catch(() => ""));
    throw new HttpError(502, "Transcription failed. You can paste your lyrics instead.");
  }
  const data = (await res.json()) as WhisperResponse;
  const words: TimedWord[] = (data.words ?? []).map((w) => ({ text: w.word, start: w.start, end: w.end }));
  const segments: TimedSegment[] = (data.segments ?? []).map((s) => ({ start: s.start, end: s.end, text: s.text }));
  return NextResponse.json({ language: data.language ?? null, text: data.text ?? "", lines: groupWords(words, segments) });
});
