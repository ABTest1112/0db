"use client";

import { useRef } from "react";
import { cx } from "@/components/studio/ui";
import { useTick } from "@/components/studio/hooks";
import { Waveform, type Region } from "@/components/studio/waveform";
import { fmt } from "@/lib/i18n/config";
import { useMessages } from "@/lib/i18n/client";
import { formatTime } from "@/lib/studio/audio/analyze";
import type { AudioAnalysis } from "@/lib/studio/audio/dsp";
import type { TranscriberState } from "@/lib/studio/audio/transcriber";
import type { SegmentPlayer } from "@/lib/studio/engine/player";
import { CheckCircle, Close, Minus, Pause, Play, Plus, Rewind } from "./icons";
import { flowCard, iconButton, tinyLabel } from "./ui";

export type LoadedSong = {
  title: string;
  fileName: string;
  file: Blob | null;
  buffer: AudioBuffer;
  peaks: Float32Array;
  peakRate: number;
};

export const LANGUAGES = ["auto", "en", "he", "es", "fr", "de", "pt", "it", "ar", "ru", "ja", "ko", "zh", "hi", "tr", "nl", "pl"] as const;
export const ZOOMS = [1, 2, 4, 8];

type Props = {
  song: LoadedSong | null;
  loading: boolean;
  error: string | null;
  analysis: AudioAnalysis | null;
  region: Region;
  onRegion: (r: Region, done: boolean) => void;
  player: SegmentPlayer | null;
  playing: boolean;
  zoom: number;
  onZoom: (z: number) => void;
  language: string;
  onLanguage: (l: string) => void;
  lyrics: TranscriberState | null;
  onRemove: () => void;
};

function TimeReadout({ player, offset, duration }: { player: SegmentPlayer | null; offset: number; duration: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useTick(() => {
    if (!ref.current) return;
    const t = offset + (player?.time() ?? 0);
    ref.current.textContent = `${formatTime(t)} / ${formatTime(duration)}`;
  });
  return (
    <span ref={ref} dir="ltr" className="font-mono text-[13px] tabular-nums text-ink-2">
      {formatTime(offset)} / {formatTime(duration)}
    </span>
  );
}

export function SongStep(p: Props) {
  const m = useMessages("setup");
  const s = m.song;
  const zi = Math.max(0, ZOOMS.indexOf(p.zoom));

  return (
    <div className={cx(flowCard, "p-5 sm:p-7")}>
      <div className="flex items-start gap-3">
        <CheckCircle className="mt-0.5 size-6 shrink-0" />
        <div className="min-w-0">
          <h2 className="text-xl font-semibold tracking-[-0.02em] text-ink sm:text-2xl">{s.title}</h2>
          <p className="mt-1 text-sm text-muted">{s.sub}</p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-full border border-line/50 bg-card-3 py-1.5 pe-1.5 ps-4">
          <span className="truncate text-sm font-medium text-ink" title={p.song?.fileName}>
            {p.song?.fileName ?? "…"}
          </span>
          <button
            type="button"
            onClick={p.onRemove}
            aria-label={s.remove}
            title={s.remove}
            className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-black/5 hover:text-ink"
          >
            <Close className="size-3.5" />
          </button>
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-muted">
          <span className={tinyLabel}>{s.language}</span>
          <select
            value={p.language}
            onChange={(e) => p.onLanguage(e.target.value)}
            title={s.languageHint}
            className="h-8 rounded-full border border-line/60 bg-card pe-8 ps-3 text-[13px] font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink/30"
          >
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {m.languages[l]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {p.error ? (
        <p role="alert" className="mt-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {p.error}
        </p>
      ) : !p.song || p.loading ? (
        <div className="mt-6 flex h-40 flex-col items-center justify-center gap-3 rounded-2xl bg-card-2 text-sm text-muted" role="status">
          <span className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" aria-hidden />
          {s.reading}
        </div>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3" dir="ltr">
            <div className="flex items-center gap-2">
              <button
                type="button"
                className={iconButton}
                onClick={() => p.player?.seek(0)}
                aria-label={s.rewind}
                title={s.rewind}
              >
                <Rewind className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => p.player?.toggle()}
                aria-label={p.playing ? s.pause : s.play}
                title={p.playing ? s.pause : s.play}
                className="inline-flex size-11 items-center justify-center rounded-full bg-ink text-white shadow-sm transition hover:bg-black active:scale-95"
              >
                {p.playing ? <Pause className="size-5" /> : <Play className="size-5 translate-x-px" />}
              </button>
              <TimeReadout player={p.player} offset={p.region.start} duration={p.song.buffer.duration} />
            </div>
            <div className="inline-flex items-center gap-1 rounded-full border border-line/50 bg-card p-1">
              <button
                type="button"
                className="inline-flex size-7 items-center justify-center rounded-full text-ink transition hover:bg-black/5 disabled:opacity-35"
                onClick={() => p.onZoom(ZOOMS[Math.max(0, zi - 1)])}
                disabled={zi === 0}
                aria-label={s.zoomOut}
                title={s.zoomOut}
              >
                <Minus className="size-3.5" />
              </button>
              <span className="min-w-10 text-center font-mono text-xs tabular-nums text-ink-2">{p.zoom.toFixed(1)}×</span>
              <button
                type="button"
                className="inline-flex size-7 items-center justify-center rounded-full text-ink transition hover:bg-black/5 disabled:opacity-35"
                onClick={() => p.onZoom(ZOOMS[Math.min(ZOOMS.length - 1, zi + 1)])}
                disabled={zi === ZOOMS.length - 1}
                aria-label={s.zoomIn}
                title={s.zoomIn}
              >
                <Plus className="size-3.5" />
              </button>
            </div>
          </div>

          <Waveform
            className="mt-4"
            peaks={p.song.peaks}
            peakRate={p.song.peakRate}
            duration={p.song.buffer.duration}
            region={p.region}
            onRegionChange={p.onRegion}
            zoom={p.zoom}
            beats={p.analysis?.beats}
            getPlayhead={() => (p.player?.playing ? p.region.start + p.player.time() : null)}
            maxRegion={Math.min(60, p.song.buffer.duration)}
            minRegion={Math.min(5, p.song.buffer.duration)}
          />

          <LyricsStatus state={p.lyrics} bpm={p.analysis?.bpm ?? null} />
        </>
      )}
    </div>
  );
}

function LyricsStatus({ state, bpm }: { state: TranscriberState | null; bpm: number | null }) {
  const s = useMessages("setup").song;
  let text: string | null = null;
  let tone: "busy" | "done" | "warn" = "busy";
  if (state?.status === "running") {
    text = state.phase === "downloading" && state.modelPct != null ? fmt(s.lyricsModel, { pct: Math.round(state.modelPct) }) : s.lyricsRunning;
  } else if (state?.status === "done") {
    text = s.lyricsDone;
    tone = "done";
  } else if (state?.status === "error") {
    text = s.lyricsFailed;
    tone = "warn";
  }
  if (!text && !bpm) return null;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted" aria-live="polite">
      {bpm ? (
        <span className="inline-flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-emerald-500" />
          {fmt(s.bpm, { n: Math.round(bpm) })}
        </span>
      ) : null}
      {text && (
        <span className="inline-flex items-center gap-1.5">
          <span
            className={cx(
              "size-1.5 rounded-full",
              tone === "busy" && "animate-pulse bg-amber-500",
              tone === "done" && "bg-emerald-500",
              tone === "warn" && "bg-red-400",
            )}
          />
          {text}
        </span>
      )}
    </div>
  );
}
