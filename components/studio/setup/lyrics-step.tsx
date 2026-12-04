"use client";

import { useState } from "react";
import type { LyricLine } from "@/lib/db/schema";
import { autoTimeLyrics, distributeLine, lineFromWords, lyricsToText } from "@/lib/studio/lyrics";
import type { AudioAnalysis } from "@/lib/studio/audio/dsp";
import type { Region } from "../waveform";
import { Button, Card, cx, Eyebrow, Icon, Notice, Segmented, Spinner, Toggle } from "../ui";

export type LyricsState =
  | { status: "idle" }
  | { status: "running"; detail?: string }
  | { status: "done"; language: string | null; range: Region }
  | { status: "unavailable" }
  | { status: "error"; message: string; range: Region };

const round = (x: number) => Math.round(x * 100) / 100;

export function LyricsStep({
  lyrics,
  region,
  state,
  analysis,
  showLyrics,
  onShowLyrics,
  onChange,
  onRetry,
  canTranscribe,
}: {
  lyrics: LyricLine[];
  region: Region;
  state: LyricsState;
  analysis: AudioAnalysis | null;
  showLyrics: boolean;
  onShowLyrics: (v: boolean) => void;
  onChange: (lines: LyricLine[]) => void;
  onRetry: () => void;
  canTranscribe: boolean;
}) {
  const inRegion = lyrics.filter((l) => l.end > region.start && l.start < region.end);
  const outside = lyrics.filter((l) => !(l.end > region.start && l.start < region.end));
  const [tab, setTab] = useState<"lines" | "paste">(inRegion.length || state.status === "running" ? "lines" : "paste");
  const [paste, setPaste] = useState(() => lyricsToText(inRegion));

  const replaceRegion = (lines: LyricLine[]) => onChange([...outside, ...lines].sort((a, b) => a.start - b.start));

  const updateLine = (idx: number, next: LyricLine[]) => {
    const copy = inRegion.slice();
    copy.splice(idx, 1, ...next);
    replaceRegion(copy);
  };

  const setText = (idx: number, text: string) => {
    const line = inRegion[idx];
    const tokens = text.split(/\s+/).filter(Boolean);
    if (!tokens.length) return updateLine(idx, [{ ...line, text, words: [] }]);
    if (tokens.length === line.words.length) {
      updateLine(idx, [lineFromWords(line.words.map((w, k) => ({ ...w, text: tokens[k] })))]);
    } else {
      const lines = distributeLine(text, line.start, line.end);
      updateLine(idx, lines.length ? [lineFromWords(lines.flatMap((l) => l.words))] : []);
    }
  };

  const setTiming = (idx: number, which: "start" | "end", rel: number) => {
    const line = inRegion[idx];
    const abs = region.start + rel;
    const start = which === "start" ? Math.min(abs, line.end - 0.1) : line.start;
    const end = which === "end" ? Math.max(abs, line.start + 0.1) : line.end;
    // Rescale word timings into the new span.
    const span = Math.max(0.01, line.end - line.start);
    const words = line.words.map((w) => ({
      text: w.text,
      start: round(start + ((w.start - line.start) / span) * (end - start)),
      end: round(start + ((w.end - line.start) / span) * (end - start)),
    }));
    updateLine(idx, [{ ...lineFromWords(words), start: round(start), end: round(end) }]);
  };

  const addLine = () => {
    const last = inRegion[inRegion.length - 1];
    const s = last ? Math.min(region.end - 0.5, last.end + 0.2) : region.start + 0.5;
    const lines = distributeLine("new line", s, Math.min(region.end, s + 1.5));
    replaceRegion([...inRegion, ...lines]);
  };

  return (
    <div className="space-y-5">
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Eyebrow>Lyrics</Eyebrow>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-ink">Transcribed and timed while you set up</h2>
            <div className="mt-2 text-sm text-muted">
              {state.status === "running" && (
                <span className="inline-flex items-center gap-2">
                  <Spinner className="h-3.5 w-3.5" /> {state.detail ?? "Listening to your vocals…"}
                </span>
              )}
              {state.status === "idle" && (canTranscribe ? "Waiting for the beat analysis…" : "Paste your lyrics below.")}
              {state.status === "done" && (
                <span>
                  Transcribed{state.language ? ` · ${state.language}` : ""} · {inRegion.length} line{inRegion.length === 1 ? "" : "s"} in your
                  selection. Edit anything that&apos;s off.
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Toggle checked={showLyrics} onChange={onShowLyrics} label="Lyrics in videos" />
            {canTranscribe && state.status !== "running" && state.status !== "unavailable" && (
              <Button size="sm" onClick={onRetry}>
                Re-transcribe
              </Button>
            )}
          </div>
        </div>
        {state.status === "unavailable" && (
          <Notice className="mt-4">
            Automatic transcription isn&apos;t configured on this server. Paste your lyrics and they&apos;ll be timed to the
            beat for you.
          </Notice>
        )}
        {state.status === "error" && (
          <Notice tone="warn" className="mt-4">
            {state.message} You can paste lyrics instead, or{" "}
            <button className="font-medium underline" onClick={onRetry}>
              try again
            </button>
            .
          </Notice>
        )}
      </Card>

      <Card className={cx("p-5 sm:p-6", !showLyrics && "opacity-60")}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <Segmented
            value={tab}
            onChange={(t) => {
              if (t === "paste") setPaste(lyricsToText(inRegion));
              setTab(t);
            }}
            options={[
              { id: "lines", label: "Timed lines" },
              { id: "paste", label: "Paste lyrics" },
            ]}
          />
          {tab === "lines" && (
            <Button size="sm" variant="ghost" onClick={addLine}>
              <Icon name="plus" /> Add line
            </Button>
          )}
        </div>

        {tab === "lines" ? (
          inRegion.length ? (
            <ul className="divide-y divide-line/20">
              {inRegion.map((line, i) => (
                <li key={`${i}-${line.start}`} className="flex items-center gap-3 py-2">
                  <TimeInput value={line.start - region.start} onChange={(v) => setTiming(i, "start", v)} label="Start" />
                  <span className="text-muted">→</span>
                  <TimeInput value={line.end - region.start} onChange={(v) => setTiming(i, "end", v)} label="End" />
                  <input
                    defaultValue={line.text}
                    onBlur={(e) => e.target.value !== line.text && setText(i, e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                    className="min-w-0 flex-1 rounded-xl border border-transparent bg-card-3 px-3 py-2 text-sm text-ink outline-none focus:border-line"
                    aria-label="Line text"
                  />
                  <button
                    className="rounded-full p-2 text-muted hover:bg-black/5 hover:text-ink"
                    aria-label="Delete line"
                    onClick={() => updateLine(i, [])}
                  >
                    <Icon name="x" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-muted">
              {state.status === "running" ? "Lines will appear here in a moment." : "No lyrics in this part yet."}
            </p>
          )
        ) : (
          <div>
            <textarea
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              rows={9}
              placeholder={"One line per row\nThey'll be spread across your selection on the beat"}
              className="w-full resize-y rounded-2xl border border-line/40 bg-card-3 p-4 text-sm leading-relaxed text-ink outline-none focus:border-line"
            />
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="text-xs text-muted">Only the part you picked gets timed. You can fine-tune each line afterwards.</p>
              <Button
                variant="primary"
                disabled={!paste.trim()}
                onClick={() => {
                  const lines = autoTimeLyrics(
                    paste,
                    region,
                    analysis?.beats ?? [],
                    analysis ? { values: analysis.energy, rate: analysis.energyRate } : undefined,
                  );
                  replaceRegion(lines);
                  setTab("lines");
                }}
              >
                Time to the beat
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

function TimeInput({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <input
      type="number"
      step={0.05}
      aria-label={label}
      key={value.toFixed(2)}
      defaultValue={value.toFixed(2)}
      onBlur={(e) => {
        const v = Number(e.target.value);
        if (Number.isFinite(v) && Math.abs(v - value) > 0.001) onChange(v);
      }}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      className="w-[4.5rem] rounded-xl bg-card-3 px-2 py-2 text-right text-xs tabular-nums text-ink-2 outline-none focus:ring-1 focus:ring-line"
    />
  );
}
