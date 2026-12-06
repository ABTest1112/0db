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

// Lets the client choose between server transcription and in-browser Whisper.
export function GET() {
  return NextResponse.json({ server: features.transcription });
}

const LANGUAGE = /^[a-z]{2,3}$/;

// Receives a 16 kHz mono WAV and returns timed words + lyric lines relative to the start of that audio.
// Optional `language` (ISO 639-1, e.g. "he"); omitted or "auto" lets Whisper detect it.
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
  const rawLang = form?.get("language");
  const language = typeof rawLang === "string" && LANGUAGE.test(rawLang) ? rawLang : null;

  // Groq (free tier) is preferred; both speak the same OpenAI-compatible API.
  const groq = Boolean(env.GROQ_API_KEY);
  const body = new FormData();
  body.append("file", file, file.name || "clip.wav");
  body.append("model", groq ? "whisper-large-v3-turbo" : "whisper-1");
  body.append("response_format", "verbose_json");
  body.append("timestamp_granularities[]", "word");
  body.append("timestamp_granularities[]", "segment");
  if (language) body.append("language", language);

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
  return NextResponse.json({
    language: toCode(data.language) ?? language,
    text: data.text ?? "",
    words,
    lines: groupWords(words, segments),
  });
});

// verbose_json reports the language as an English name ("hebrew"); store ISO codes.
const NAME_TO_CODE: Record<string, string> = {
  english: "en", hebrew: "he", spanish: "es", french: "fr", german: "de", portuguese: "pt", arabic: "ar", russian: "ru",
  japanese: "ja", korean: "ko", italian: "it", dutch: "nl", turkish: "tr", hindi: "hi", chinese: "zh", polish: "pl",
};
function toCode(lang: string | undefined) {
  if (!lang) return null;
  const l = lang.toLowerCase();
  return LANGUAGE.test(l) ? l : (NAME_TO_CODE[l] ?? null);
}

