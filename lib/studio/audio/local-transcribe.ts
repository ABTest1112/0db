"use client";

import type { LyricLine } from "@/lib/db/schema";
import { groupWords, type TimedWord } from "@/lib/studio/lyrics";

type Msg =
  | { type: "progress"; progress: number; model: string }
  | { type: "status"; id: number; status: string; model: string }
  | { type: "done"; id: number; text: string; words: TimedWord[]; model: string }
  | { type: "error"; id: number; message: string };

let worker: Worker | null = null;
let seq = 0;

export type BrowserAsrProgress = { phase: "downloading" | "transcribing"; pct?: number };

// Model downloads once (base ≈80 MB for English, small ≈250 MB for other languages), then the browser caches it.
export function browserModelFor(language: string | null | undefined): "base" | "small" {
  return !language || language === "en" ? "base" : "small";
}

// Transcribes 16 kHz mono PCM in a worker. `language` is an ISO 639-1 code; null = English default.
export function transcribeInBrowser(
  pcm16k: Float32Array,
  onProgress?: (info: BrowserAsrProgress) => void,
  options: { language?: string | null } = {},
): Promise<{ lines: LyricLine[]; text: string; words: TimedWord[] }> {
  worker ??= new Worker(new URL("./whisper.worker.ts", import.meta.url), { type: "module" });
  const w = worker;
  const id = ++seq;
  const language = options.language ?? null;
  return new Promise((resolve, reject) => {
    const onMessage = (e: MessageEvent<Msg>) => {
      const m = e.data;
      if (m.type === "progress") return onProgress?.({ phase: "downloading", pct: m.progress });
      if (m.id !== id) return;
      if (m.type === "status") return onProgress?.({ phase: "transcribing" });
      w.removeEventListener("message", onMessage);
      w.removeEventListener("error", onError);
      if (m.type === "done") resolve({ text: m.text, words: m.words, lines: groupWords(m.words) });
      else reject(new Error(m.message));
    };
    const onError = (e: ErrorEvent) => {
      w.removeEventListener("message", onMessage);
      w.removeEventListener("error", onError);
      worker?.terminate();
      worker = null;
      reject(e.error ?? new Error(e.message || "The lyrics model crashed."));
    };
    w.addEventListener("message", onMessage);
    w.addEventListener("error", onError);
    w.postMessage({ id, audio: pcm16k, language, model: browserModelFor(language) });
  });
}
