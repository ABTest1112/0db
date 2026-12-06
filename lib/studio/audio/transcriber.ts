"use client";

import type { LyricLine } from "@/lib/db/schema";
import { groupWords, type TimedWord } from "@/lib/studio/lyrics";
import { encodeWav, sliceTo16kMono } from "./analyze";
import { transcribeInBrowser } from "./local-transcribe";

// Background lyric transcription for a whole song. Starts as soon as the song is decoded, works
// outward from the part the user is looking at, and uses the server (Groq/OpenAI) when configured,
// otherwise free in-browser Whisper.

export type Range = { start: number; end: number };

export type TranscriberState = {
  status: "idle" | "running" | "done" | "error";
  phase: "downloading" | "transcribing" | null;
  modelPct: number | null;
  lines: LyricLine[]; // song-absolute
  language: string | null; // ISO 639-1 (detected by the server or the one we asked for)
  error: string | null;
};

type Chunk = Range & { state: "pending" | "running" | "done" | "failed" };

const BROWSER_CHUNK = 28;
const SERVER_CHUNK = 600;
const PAD = 1;

// "auto" in the browser can't detect (transformers.js has no language detection), so follow the UI locale.
export function browserLanguage(choice: string | undefined | null, locale: string): string {
  if (choice && choice !== "auto") return choice;
  return locale === "he" ? "he" : "en";
}

let serverProbe: Promise<boolean> | null = null;
export function serverTranscriptionAvailable(): Promise<boolean> {
  serverProbe ??= fetch("/api/transcribe", { credentials: "same-origin" })
    .then((r) => (r.ok ? r.json() : { server: false }))
    .then((d: { server?: boolean }) => d.server === true)
    .catch(() => false);
  return serverProbe;
}

export class SongTranscriber {
  private chunks: Chunk[] = [];
  private words: TimedWord[] = [];
  private focusRange: Range;
  private pumping = false;
  private disposed = false;
  private listeners = new Set<() => void>();
  private server: boolean;
  state: TranscriberState = { status: "idle", phase: null, modelPct: null, lines: [], language: null, error: null };

  constructor(
    private buffer: AudioBuffer,
    private opts: { language: string | null; server: boolean; browserLanguage: string },
    focus: Range,
  ) {
    this.server = opts.server;
    this.focusRange = focus;
    this.chunks = this.grid(0, buffer.duration, this.server ? SERVER_CHUNK : BROWSER_CHUNK);
  }

  private grid(from: number, to: number, size: number): Chunk[] {
    const out: Chunk[] = [];
    for (let s = from; s < to - 0.05; s += size) out.push({ start: s, end: Math.min(to, s + size), state: "pending" });
    return out;
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private set(patch: Partial<TranscriberState>) {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn();
  }

  start() {
    void this.pump();
  }

  focus(range: Range) {
    this.focusRange = range;
  }

  private overlapping(r: Range) {
    return this.chunks.filter((c) => c.end > r.start && c.start < r.end);
  }

  covers(r: Range) {
    return this.overlapping(r).every((c) => c.state === "done" || c.state === "failed");
  }

  // 0..1 share of the range already transcribed.
  progressFor(r: Range) {
    const list = this.overlapping(r);
    if (!list.length) return 1;
    return list.filter((c) => c.state === "done" || c.state === "failed").length / list.length;
  }

  waitFor(r: Range): Promise<void> {
    if (this.covers(r) || this.disposed) return Promise.resolve();
    return new Promise((resolve) => {
      const off = this.subscribe(() => {
        if (this.covers(r) || this.disposed) {
          off();
          resolve();
        }
      });
    });
  }

  dispose() {
    this.disposed = true;
    for (const fn of this.listeners) fn();
    this.listeners.clear();
  }

  private next(): Chunk | null {
    const pending = this.chunks.filter((c) => c.state === "pending");
    if (!pending.length) return null;
    const f = this.focusRange;
    const inFocus = pending.filter((c) => c.end > f.start && c.start < f.end);
    if (inFocus.length) return inFocus[0];
    const mid = (f.start + f.end) / 2;
    return pending.sort((a, b) => Math.abs((a.start + a.end) / 2 - mid) - Math.abs((b.start + b.end) / 2 - mid))[0];
  }

  private async pump() {
    if (this.pumping) return;
    this.pumping = true;
    this.set({ status: "running", error: null });
    let lastError: string | null = null;
    try {
      for (let c = this.next(); c && !this.disposed; c = this.next()) {
        c.state = "running";
        try {
          await this.run(c);
          c.state = "done";
        } catch (err) {
          if (this.server) {
            // Server unavailable / rate-limited: carry on in the browser for whatever is left.
            this.server = false;
            const rest = this.chunks.filter((x) => x.state !== "done" && x !== c);
            this.chunks = [
              ...this.chunks.filter((x) => x.state === "done"),
              ...this.grid(c.start, c.end, BROWSER_CHUNK),
              ...rest.flatMap((x) => this.grid(x.start, x.end, BROWSER_CHUNK)),
            ].sort((a, b) => a.start - b.start);
            continue;
          }
          c.state = "failed";
          lastError = err instanceof Error ? err.message : "Transcription failed.";
        }
        this.set({ lines: groupWords(this.words) });
      }
    } finally {
      this.pumping = false;
    }
    if (this.disposed) return;
    const allFailed = this.chunks.every((c) => c.state === "failed");
    this.set({ status: allFailed ? "error" : "done", phase: null, error: allFailed ? lastError : null });
  }

  private async run(c: Chunk) {
    const s = Math.max(0, c.start - PAD);
    const e = Math.min(this.buffer.duration, c.end + PAD);
    const pcm = await sliceTo16kMono(this.buffer, s, e);
    let words: TimedWord[];
    if (this.server) {
      this.set({ phase: "transcribing" });
      const fd = new FormData();
      fd.append("file", encodeWav(pcm, 16000), "clip.wav");
      if (this.opts.language) fd.append("language", this.opts.language);
      const res = await fetch("/api/transcribe", { method: "POST", body: fd, credentials: "same-origin" });
      const data = (await res.json().catch(() => ({}))) as { words?: TimedWord[]; language?: string | null; error?: string };
      if (!res.ok) throw new Error(data.error ?? `Transcription failed (${res.status})`);
      words = data.words ?? [];
      if (data.language && !this.state.language) this.set({ language: data.language });
    } else {
      const out = await transcribeInBrowser(
        pcm,
        (p) => {
          if (this.disposed) return;
          if (p.phase === "downloading") this.set({ phase: "downloading", modelPct: p.pct ?? null });
          else this.set({ phase: "transcribing" });
        },
        { language: this.opts.browserLanguage },
      );
      words = out.words;
      if (!this.state.language) this.set({ language: this.opts.browserLanguage });
    }
    for (const w of words) {
      const start = w.start + s;
      if (start < c.start || start >= c.end) continue;
      this.words.push({ text: w.text, start: Math.round(start * 1000) / 1000, end: Math.round((w.end + s) * 1000) / 1000 });
    }
    this.words.sort((a, b) => a.start - b.start);
  }
}
