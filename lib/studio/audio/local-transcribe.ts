"use client";

import type { LyricLine } from "@/lib/db/schema";
import { groupWords, type TimedWord } from "@/lib/studio/lyrics";

type Msg =
  | { type: "progress"; progress: number; file?: string }
  | { type: "status"; id: number; status: string }
  | { type: "done"; id: number; text: string; words: TimedWord[] }
  | { type: "error"; id: number; message: string };

let worker: Worker | null = null;
let seq = 0;

// Transcribes 16 kHz mono PCM in a worker. Model (~80 MB) downloads once, then is cached by the browser.
export function transcribeInBrowser(
  pcm16k: Float32Array,
  onProgress?: (info: { phase: "downloading" | "transcribing"; pct?: number }) => void,
): Promise<{ lines: LyricLine[]; text: string }> {
  worker ??= new Worker(new URL("./whisper.worker.ts", import.meta.url), { type: "module" });
  const w = worker;
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const onMessage = (e: MessageEvent<Msg>) => {
      const m = e.data;
      if (m.type === "progress") return onProgress?.({ phase: "downloading", pct: m.progress });
      if (m.id !== id) return;
      if (m.type === "status") return onProgress?.({ phase: "transcribing" });
      w.removeEventListener("message", onMessage);
      if (m.type === "done") resolve({ text: m.text, lines: groupWords(m.words) });
      else reject(new Error(m.message));
    };
    w.addEventListener("message", onMessage);
    w.postMessage({ id, audio: pcm16k });
  });
}
