"use client";

import { useRef, useState } from "react";
import { ACCEPTED_AUDIO } from "@/lib/studio/pending-upload";
import { formatTime, mostEnergeticWindow } from "@/lib/studio/audio/analyze";
import type { AudioAnalysis } from "@/lib/studio/audio/dsp";
import type { SegmentPlayer } from "@/lib/studio/engine/player";
import { Waveform, type Region } from "../waveform";
import { Button, Card, cx, Eyebrow, Icon, Notice, Segmented, Spinner } from "../ui";

export type LoadedSong = {
  file: File | null;
  title: string;
  buffer: AudioBuffer;
  peaks: Float32Array;
  peakRate: number;
  existing?: { id: string; audioUrl: string };
};

export function SongDropzone({ onFile, loading, error }: { onFile: (f: File) => void; loading: boolean; error?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f) onFile(f);
      }}
      className={cx(
        "flex flex-col items-center justify-center rounded-[24px] border-2 border-dashed px-6 py-16 text-center transition",
        over ? "border-ink bg-card" : "border-line/50 bg-card/70",
      )}
    >
      {loading ? (
        <>
          <Spinner className="h-6 w-6 text-ink" />
          <p className="mt-4 text-sm text-muted">Reading your track…</p>
        </>
      ) : (
        <>
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ink text-white">
            <Icon name="music" className="h-6 w-6" />
          </span>
          <h2 className="mt-5 text-2xl font-semibold tracking-tight text-ink">Drop your song</h2>
          <p className="mt-2 max-w-sm text-sm text-muted">MP3, WAV, FLAC or M4A. It stays in your browser until you choose to save it.</p>
          <Button variant="primary" className="mt-6" onClick={() => input.current?.click()}>
            Choose a file
          </Button>
          <input
            ref={input}
            type="file"
            accept={ACCEPTED_AUDIO}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFile(f);
              e.target.value = "";
            }}
          />
        </>
      )}
      {error && (
        <Notice tone="error" className="mt-6 max-w-md text-left">
          {error}
        </Notice>
      )}
    </div>
  );
}

const PRESETS = [7, 15, 30, 60];

export function SongStep({
  song,
  analysis,
  analyzing,
  region,
  onRegion,
  onTitle,
  onReplace,
  player,
  playing,
}: {
  song: LoadedSong;
  analysis: AudioAnalysis | null;
  analyzing: boolean;
  region: Region;
  onRegion: (r: Region, done: boolean) => void;
  onTitle: (t: string) => void;
  onReplace: () => void;
  player: SegmentPlayer | null;
  playing: boolean;
}) {
  const duration = song.buffer.duration;
  const len = region.end - region.start;
  const preset = PRESETS.find((p) => Math.abs(p - len) < 0.05) ?? 0;

  const setLength = (L: number) => {
    const l = Math.min(L, duration);
    const center = (region.start + region.end) / 2;
    let s = Math.max(0, center - l / 2);
    if (analysis) {
      // Snap the start to the nearest downbeat.
      let best = s;
      let d = Infinity;
      for (const b of analysis.downbeats) {
        if (Math.abs(b - s) < d && b + l <= duration) {
          d = Math.abs(b - s);
          best = b;
        }
      }
      if (d < 2) s = best;
    }
    s = Math.min(s, duration - l);
    onRegion({ start: s, end: s + l }, true);
  };

  return (
    <div className="space-y-5">
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <Eyebrow>Song</Eyebrow>
            <input
              value={song.title}
              onChange={(e) => onTitle(e.target.value)}
              maxLength={200}
              aria-label="Song title"
              className="mt-1 w-full truncate bg-transparent text-2xl font-semibold tracking-tight text-ink outline-none placeholder:text-placeholder"
              placeholder="Untitled"
            />
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
              <span className="tabular-nums">{formatTime(duration)}</span>
              {analysis ? (
                <span className="tabular-nums">{Math.round(analysis.bpm)} BPM · {analysis.beats.length} beats</span>
              ) : analyzing ? (
                <span className="inline-flex items-center gap-2">
                  <Spinner className="h-3 w-3" /> Finding the beat…
                </span>
              ) : null}
            </div>
          </div>
          {!song.existing && (
            <Button size="sm" onClick={onReplace}>
              Replace song
            </Button>
          )}
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <Eyebrow>Pick the part of the track you want</Eyebrow>
            <p className="mt-1 text-sm text-muted">
              <span className="tabular-nums text-ink">
                {formatTime(region.start, true)} → {formatTime(region.end, true)}
              </span>{" "}
              · {len.toFixed(1)}s
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              value={preset}
              options={PRESETS.map((p) => ({ id: p, label: `${p}s` }))}
              onChange={(p) => setLength(p)}
            />
          </div>
        </div>
        <Waveform
          peaks={song.peaks}
          peakRate={song.peakRate}
          duration={duration}
          region={region}
          onRegionChange={onRegion}
          beats={analysis?.beats}
          downbeats={analysis?.downbeats}
          getPlayhead={() => (player?.playing ? region.start + player.time() : null)}
        />
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={() => player?.toggle()} disabled={!player}>
            <Icon name={playing ? "pause" : "play"} />
            {playing ? "Pause" : "Play selection"}
          </Button>
          {analysis && (
            <Button
              onClick={() => {
                const l = Math.min(len, duration);
                const s = mostEnergeticWindow(analysis, l);
                onRegion({ start: s, end: s + l }, true);
              }}
            >
              Jump to the loudest part
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
