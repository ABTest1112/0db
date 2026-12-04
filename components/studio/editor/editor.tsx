"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import type { ClipSource, VideoSpec } from "@/lib/studio/types";
import type { StudioEnv } from "@/lib/studio/env";
import { loadSongAudio, loadVideo, saveSpecs, type StudioBatch, type StudioVideo } from "@/lib/studio/repo";
import { computePeaks, formatTime } from "@/lib/studio/audio/analyze";
import { SegmentPlayer } from "@/lib/studio/engine/player";
import { AssetManager } from "@/lib/studio/engine/assets";
import { cutAt, deleteCut, deleteWord, moveWord, normalizeSpecLyrics } from "@/lib/studio/engine/edit";
import { proceduralClips } from "@/lib/studio/clips/collections";
import { fontRegistry } from "@/lib/studio/fonts/registry";
import { fetchRemaining } from "@/lib/studio/export-flow";
import { FPS } from "@/lib/studio/engine/render";
import { SpecCanvas } from "../previews";
import { SafeZoneOverlay } from "../safe-zone";
import { ExportDialog, useExporter } from "../export-dialog";
import { useTick } from "../hooks";
import { Button, cx, Icon, Notice, Spinner } from "../ui";
import { Timeline, type Selection } from "./timeline";
import { SidePanel } from "./side-panel";

type History = { past: VideoSpec[]; future: VideoSpec[] };

export function Editor({ videoId, env }: { videoId: string; env: StudioEnv }) {
  const [batch, setBatch] = useState<StudioBatch | null>(null);
  const [video, setVideo] = useState<StudioVideo | null>(null);
  const [spec, setSpec] = useState<VideoSpec | null>(null);
  const [saved, setSaved] = useState<VideoSpec | null>(null);
  const [history, setHistory] = useState<History>({ past: [], future: [] });
  const [error, setError] = useState<string | null>(null);
  const [audio, setAudio] = useState<{ peaks: Float32Array; rate: number } | null>(null);
  const [player, setPlayer] = useState<SegmentPlayer | null>(null);
  const [selection, setSelection] = useState<Selection>(null);
  const [zoom, setZoom] = useState(1);
  const [safe, setSafe] = useState(false);
  const [saving, setSaving] = useState<"idle" | "saving" | "error">("idle");
  const [remaining, setRemaining] = useState<number | null>(null);
  const [assets] = useState(() => new AssetManager("preview"));
  const liveBefore = useRef<VideoSpec | null>(null);
  const timeRef = useRef<HTMLSpanElement>(null);

  const sub = useCallback((cb: () => void) => (player ? player.subscribe(cb) : () => {}), [player]);
  const playing = useSyncExternalStore(sub, () => !!player?.playing, () => false);

  useEffect(() => {
    let alive = true;
    loadVideo(videoId)
      .then(({ batch: b, video: v }) => {
        if (!alive) return;
        setBatch(b);
        setVideo(v);
        setSpec(v.spec);
        setSaved(v.spec);
        if (env.user) void fontRegistry.loadUserFonts();
        void fontRegistry.ensure([v.spec.font]);
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : "Couldn't load this video."));
    fetchRemaining(env).then((n) => alive && setRemaining(n));
    return () => {
      alive = false;
    };
  }, [videoId, env]);

  useEffect(() => () => assets.dispose(), [assets]);

  const segKey = spec ? `${spec.segment.start}:${spec.segment.end}` : "";
  useEffect(() => {
    if (!batch || !spec) return;
    const p = new SegmentPlayer(null, spec.segment.start, spec.segment.end);
    let alive = true;
    loadSongAudio(batch)
      .then((buf) => {
        if (!alive) return;
        p.setBuffer(buf);
        setAudio({ peaks: computePeaks(buf, 256), rate: buf.sampleRate / 256 });
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : "Couldn't load the song."));
    const raf = requestAnimationFrame(() => setPlayer(p));
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      p.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batch, segKey]);

  useTick(() => {
    if (timeRef.current && player) timeRef.current.textContent = formatTime(player.time(), true);
  });

  const commit = useCallback(
    (next: VideoSpec, before?: VideoSpec) => {
      if (!spec) return;
      const prev = before ?? liveBefore.current ?? spec;
      liveBefore.current = null;
      setHistory((h) => ({ past: [...h.past.slice(-99), prev], future: [] }));
      setSpec(next);
    },
    [spec],
  );

  const live = useCallback(
    (next: VideoSpec) => {
      if (!liveBefore.current) liveBefore.current = spec;
      setSpec(next);
    },
    [spec],
  );

  const liveEnd = useCallback(() => {
    const before = liveBefore.current;
    liveBefore.current = null;
    if (before && spec && before !== spec) setHistory((h) => ({ past: [...h.past.slice(-99), before], future: [] }));
  }, [spec]);

  const undo = useCallback(() => {
    if (!spec || !history.past.length) return;
    const prev = history.past[history.past.length - 1];
    setHistory({ past: history.past.slice(0, -1), future: [spec, ...history.future] });
    setSpec(prev);
  }, [spec, history]);

  const redo = useCallback(() => {
    if (!spec || !history.future.length) return;
    const [next, ...rest] = history.future;
    setHistory({ past: [...history.past, spec], future: rest });
    setSpec(next);
  }, [spec, history]);

  const dirty = !!spec && spec !== saved;

  const save = useCallback(async () => {
    if (!batch || !video || !spec) return;
    setSaving("saving");
    const clean = normalizeSpecLyrics(spec);
    try {
      await saveSpecs(batch, [{ id: video.id, spec: clean }]);
      setSpec(clean);
      setSaved(clean);
      setSaving("idle");
    } catch {
      setSaving("error");
    }
  }, [batch, video, spec]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const getAudio = useCallback(() => (batch ? loadSongAudio(batch) : Promise.resolve(null)), [batch]);
  const exporter = useExporter(env, batch, getAudio, setRemaining);

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (!spec || !player) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void save();
      } else if (e.key === " ") {
        e.preventDefault();
        player.toggle();
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        const dir = e.key === "ArrowLeft" ? -1 : 1;
        if (selection?.type === "word") {
          const w = spec.lyrics[selection.li]?.words[selection.wi];
          if (w) commit(moveWord(spec, selection.li, selection.wi, w.start + dir * (e.shiftKey ? 0.25 : 0.05)));
        } else {
          const beat = spec.beats?.length && spec.beats.length > 1 ? spec.beats[1] - spec.beats[0] : 0.5;
          player.seek(player.time() + dir * (e.shiftKey ? beat : 1 / FPS));
        }
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (selection?.type === "word") {
          commit(deleteWord(spec, selection.li, selection.wi));
          setSelection(null);
        } else if (selection?.type === "cut" && spec.cuts.length > 1) {
          commit(deleteCut(spec, selection.index));
          setSelection(null);
        }
      } else if (e.key === "Escape") setSelection(null);
      else if (e.key.toLowerCase() === "c" && !mod) {
        const i = cutAt(spec, player.time());
        if (i >= 0) setSelection({ type: "cut", index: i });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [spec, player, selection, undo, redo, save, commit]);

  if (error) {
    return (
      <div className="mx-auto w-full max-w-lg px-4 py-20">
        <Notice tone="error">{error}</Notice>
        <Link href="/studio" className="mt-4 inline-block text-sm font-medium underline">
          Back to the Studio
        </Link>
      </div>
    );
  }
  if (!batch || !video || !spec) {
    return (
      <div className="flex flex-1 items-center justify-center py-32">
        <Spinner className="h-6 w-6 text-ink" />
      </div>
    );
  }

  const clipPool: ClipSource[] = dedupe([...(spec.clips ?? []), ...(batch.settings.clips ?? []), ...(batch.settings.clips?.length ? [] : proceduralClips("night-drive"))]);
  const n = batch.videos.findIndex((v) => v.id === video.id) + 1;
  const aspectClass = spec.aspect === "1:1" ? "aspect-square" : spec.aspect === "4:5" ? "aspect-[4/5]" : "aspect-[9/16]";

  return (
    <div className="flex flex-1 flex-col">
      <div className="border-b border-line/25 bg-bg/90">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <Link href={`/batch/${batch.id}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
            <Icon name="back" /> {batch.name}
          </Link>
          <span className="text-line">/</span>
          <h1 className="text-sm font-semibold text-ink">Video {n || ""}</h1>
          <p className="hidden text-[11px] font-semibold uppercase tracking-[0.14em] text-muted md:block">Or take the wheel yourself</p>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button size="sm" variant="ghost" onClick={undo} disabled={!history.past.length} aria-label="Undo" title="Undo (⌘Z)">
              <Icon name="undo" />
            </Button>
            <Button size="sm" variant="ghost" onClick={redo} disabled={!history.future.length} aria-label="Redo" title="Redo (⇧⌘Z)">
              <Icon name="redo" />
            </Button>
            <Button size="sm" onClick={() => setSafe(!safe)} className={cx(safe && "border-ink")}>
              <Icon name="phone" /> App view
            </Button>
            <Button size="sm" onClick={() => void save()} disabled={!dirty || saving === "saving"}>
              {saving === "saving" ? <Spinner className="h-3 w-3" /> : dirty ? <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> : <Icon name="check" />}
              {saving === "error" ? "Retry save" : dirty ? "Save" : "Saved"}
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={exporter.state.running}
              onClick={async () => {
                if (dirty) await save();
                void exporter.start([{ ...video, spec: normalizeSpecLyrics(spec) }]);
              }}
            >
              <Icon name="download" /> Export
            </Button>
          </div>
        </div>
      </div>

      <div className="mx-auto grid w-full max-w-[1600px] flex-1 gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <div className="flex justify-center rounded-[24px] bg-card-2 p-4">
            <div className={cx("relative overflow-hidden rounded-[18px] bg-black shadow-lg", aspectClass)} style={{ height: "min(62vh, 760px)" }}>
              <SpecCanvas spec={spec} assets={assets} getTime={() => player?.time() ?? 0} isPlaying={() => !!player?.playing} maxWidth={720} />
              {safe && <SafeZoneOverlay title={batch.song.title} />}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" size="sm" onClick={() => player?.toggle()} aria-label={playing ? "Pause" : "Play"}>
              <Icon name={playing ? "pause" : "play"} />
            </Button>
            <span className="text-sm tabular-nums text-ink">
              <span ref={timeRef}>0:00.0</span>
              <span className="text-muted"> / {formatTime(spec.segment.end - spec.segment.start, true)}</span>
            </span>
            <div className="ml-auto flex items-center gap-2 text-xs text-muted">
              Zoom
              <input type="range" min={1} max={8} step={0.25} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-28 accent-[#191a1e]" />
            </div>
          </div>
          <Timeline
            spec={spec}
            player={player}
            peaks={audio?.peaks ?? null}
            peakRate={audio?.rate ?? 1}
            zoom={zoom}
            selection={selection}
            onSelect={setSelection}
            onLive={live}
            onCommit={(next, before) => commit(next, before)}
          />
          <p className="text-[11px] text-muted">
            Space play · ←/→ nudge (⇧ = beat) · drag cut points (hold Alt to skip beat snapping) · double-click a word to edit · ⌘Z undo · ⌘S save
            {remaining !== null && ` · ${remaining} export${remaining === 1 ? "" : "s"} left`}
          </p>
        </div>
        <aside className="h-fit overflow-hidden rounded-[20px] border border-line/40 bg-card lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
          <SidePanel
            spec={spec}
            clipPool={clipPool}
            selection={selection}
            onSelect={setSelection}
            getTime={() => player?.time() ?? 0}
            signedIn={!!env.user}
            onCommit={(next) => commit(next)}
            onLive={live}
            onLiveEnd={liveEnd}
          />
        </aside>
      </div>
      <ExportDialog state={exporter.state} onCancel={exporter.cancel} onClose={exporter.close} />
    </div>
  );
}

function dedupe(clips: ClipSource[]) {
  const seen = new Set<string>();
  return clips.filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)));
}
