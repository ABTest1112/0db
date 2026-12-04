"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import type { LyricLine } from "@/lib/db/schema";
import type { BatchSettings, SegmentAnalysis } from "@/lib/studio/types";
import type { StudioEnv } from "@/lib/studio/env";
import { takePendingSong } from "@/lib/studio/pending-upload";
import {
  analyzeBuffer,
  computePeaks,
  decodeAudio,
  encodeWav,
  fetchAudio,
  mostEnergeticWindow,
  sliceTo16kMono,
} from "@/lib/studio/audio/analyze";
import type { AudioAnalysis } from "@/lib/studio/audio/dsp";
import { shiftLyrics, sliceLyrics } from "@/lib/studio/lyrics";
import { transcribeInBrowser } from "@/lib/studio/audio/local-transcribe";
import { DEFAULT_SETTINGS, generateBatch, generateSpec } from "@/lib/studio/engine/generate";
import { SegmentPlayer } from "@/lib/studio/engine/player";
import { localStore } from "@/lib/studio/local-store";
import { api, ApiError, newLocalVideoId, uploadToBlob } from "@/lib/studio/repo";
import { randomId, randomSeed } from "@/lib/studio/prng";
import { SongDropzone, SongStep, type LoadedSong } from "./song-step";
import { LyricsStep, type LyricsState } from "./lyrics-step";
import { ClipsStep, defaultClipSelection, selectedClips, type ClipSelection } from "./clips-step";
import { VaryStep, type VaryState } from "./vary-step";
import type { Region } from "../waveform";
import { Button, cx, Icon, Modal, Notice, ProgressBar, RegenIcon } from "../ui";

const STEPS = ["Song", "Lyrics", "Clips", "Vary"];
const DEFAULT_LEN = 15;
const noopSubscribe = () => () => {};

function titleFromName(name: string) {
  return name.replace(/\.[a-z0-9]+$/i, "").replace(/[_]+/g, " ").trim() || "Untitled";
}

function usePlayerState(player: SegmentPlayer | null) {
  return useSyncExternalStore(
    useCallback((cb) => (player ? player.subscribe(cb) : () => {}), [player]),
    () => !!player?.playing,
    () => false,
  );
}

type GenState = { status: "idle" } | { status: "working"; stage: string; progress: number } | { status: "error"; message: string; songLimit?: boolean };

// Shared across StrictMode's double effect run so the stashed song isn't consumed twice.
let pendingTake: Promise<File | null> | null = null;
function takePendingOnce() {
  pendingTake ??= takePendingSong().catch(() => null);
  return pendingTake;
}

export function SetupWizard({ env }: { env: StudioEnv }) {
  const router = useRouter();
  const search = useSearchParams();
  const existingSongId = search.get("song");

  const [step, setStep] = useState(0);
  const [song, setSong] = useState<LoadedSong | null>(null);
  const [load, setLoad] = useState<{ loading: boolean; error?: string }>({ loading: true });
  const [analysis, setAnalysis] = useState<AudioAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [region, setRegion] = useState<Region>({ start: 0, end: DEFAULT_LEN });
  const regionTouched = useRef(false);
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);
  const [lyricsState, setLyricsState] = useState<LyricsState>({ status: "idle" });
  const lyricsEdited = useRef(false);
  const transcribeSeq = useRef(0);
  const browserAsr = useSyncExternalStore(
    noopSubscribe,
    () => typeof Worker !== "undefined" && typeof WebAssembly !== "undefined",
    () => false,
  );
  const canTranscribe = env.features.transcription || browserAsr;
  const [clipSel, setClipSel] = useState<ClipSelection>(defaultClipSelection);
  const [vary, setVary] = useState<VaryState>({
    captionStyles: DEFAULT_SETTINGS.captionStyles,
    looks: DEFAULT_SETTINGS.looks,
    framings: DEFAULT_SETTINGS.framings,
    fonts: DEFAULT_SETTINGS.fonts,
    pacing: DEFAULT_SETTINGS.pacing,
    count: DEFAULT_SETTINGS.count,
    aspect: DEFAULT_SETTINGS.aspect,
    showLyrics: true,
  });
  const [sampleSeed, setSampleSeed] = useState(1);
  const [gen, setGen] = useState<GenState>({ status: "idle" });
  const [player, setPlayer] = useState<SegmentPlayer | null>(null);
  const songLoaded = useRef(false);
  const playing = usePlayerState(player);

  // ---- Loading the song ----
  const startAnalysis = useCallback((buffer: AudioBuffer) => {
    setAnalyzing(true);
    analyzeBuffer(buffer)
      .then((a) => {
        setAnalysis(a);
        if (!regionTouched.current) {
          const len = Math.min(DEFAULT_LEN, a.duration);
          const s = mostEnergeticWindow(a, len);
          setRegion({ start: s, end: s + len });
        }
      })
      .catch(() => {
        // Keep going with a plain 120 BPM grid.
        const beats: number[] = [];
        for (let t = 0; t < buffer.duration; t += 0.5) beats.push(t);
        setAnalysis({ bpm: 120, beats, downbeats: beats.filter((_, i) => i % 4 === 0), energy: new Float32Array(0), energyRate: 10, duration: buffer.duration });
      })
      .finally(() => setAnalyzing(false));
  }, []);

  const loadBuffer = useCallback(
    (buffer: AudioBuffer, file: File | null, title: string, existing?: LoadedSong["existing"], existingLyrics?: LyricLine[]) => {
      const bucket = 256;
      songLoaded.current = true;
      setSong({ file, title, buffer, peaks: computePeaks(buffer, bucket), peakRate: buffer.sampleRate / bucket, existing });
      const len = Math.min(DEFAULT_LEN, buffer.duration);
      const s = Math.max(0, Math.min(buffer.duration - len, buffer.duration * 0.3));
      regionTouched.current = false;
      setRegion({ start: s, end: s + len });
      setAnalysis(null);
      setLyrics(existingLyrics ?? []);
      lyricsEdited.current = !!existingLyrics?.length;
      setLyricsState(existingLyrics?.length ? { status: "done", language: null, range: { start: 0, end: buffer.duration } } : { status: "idle" });
      setLoad({ loading: false });
      setStep(0);
      startAnalysis(buffer);
    },
    [startAnalysis],
  );

  const loadFile = useCallback(
    async (file: File) => {
      setLoad({ loading: true });
      try {
        if (file.size > 200 * 1024 * 1024) throw new Error("That file is over 200 MB. Try an MP3 or a shorter WAV.");
        const buffer = await decodeAudio(file);
        loadBuffer(buffer, file, titleFromName(file.name));
      } catch (err) {
        setLoad({
          loading: false,
          error:
            err instanceof Error && err.message.includes("200 MB")
              ? err.message
              : "We couldn't read that file. Try an MP3, WAV, FLAC or M4A.",
        });
      }
    },
    [loadBuffer],
  );

  useEffect(() => {
    // Re-shown via <Activity> with state intact: nothing to load.
    if (songLoaded.current) return;
    let alive = true;
    (async () => {
      try {
        if (existingSongId && env.canSave) {
          const d = await api<{ song: { id: string; title: string; audioUrl: string; lyrics: LyricLine[] | null } }>(`/api/songs/${existingSongId}`);
          const buffer = await fetchAudio(d.song.audioUrl);
          if (alive) loadBuffer(buffer, null, d.song.title, { id: d.song.id, audioUrl: d.song.audioUrl }, d.song.lyrics ?? []);
          return;
        }
        const pending = await takePendingOnce();
        if (!alive) return;
        pendingTake = null;
        if (pending) await loadFile(pending);
        else setLoad({ loading: false });
      } catch (err) {
        if (alive) setLoad({ loading: false, error: err instanceof Error ? err.message : "Couldn't load that song." });
      }
    })();
    return () => {
      alive = false;
    };
  }, [existingSongId, env.canSave, loadBuffer, loadFile]);

  // ---- Player for the selected region ----
  const buffer = song?.buffer ?? null;
  useEffect(() => {
    if (!buffer) return;
    const p = new SegmentPlayer(buffer, 0, Math.min(DEFAULT_LEN, buffer.duration));
    const id = requestAnimationFrame(() => setPlayer(p));
    return () => {
      cancelAnimationFrame(id);
      p.dispose();
      setPlayer((cur) => (cur === p ? null : cur));
    };
  }, [buffer]);

  useEffect(() => {
    player?.setSegment(region.start, region.end);
  }, [player, region]);

  // ---- Background transcription ----
  const transcribe = useCallback(
    async (r: Region) => {
      if (!song) return;
      const seq = ++transcribeSeq.current;
      const pad = 6;
      const s = Math.max(0, r.start - pad);
      const e = Math.min(song.buffer.duration, r.end + pad);
      setLyricsState({ status: "running" });
      try {
        const pcm = await sliceTo16kMono(song.buffer, s, e);
        if (!env.features.transcription) {
          const out = await transcribeInBrowser(pcm, (p) => {
            if (seq !== transcribeSeq.current) return;
            setLyricsState({
              status: "running",
              detail:
                p.phase === "downloading"
                  ? `Loading the free on-device lyrics model${p.pct != null ? ` · ${Math.round(p.pct)}%` : ""} (first time only)…`
                  : "Listening to your vocals on this device…",
            });
          });
          if (seq !== transcribeSeq.current) return;
          const lines = shiftLyrics(out.lines, s);
          setLyrics((prev) => [...prev.filter((l) => l.end <= s || l.start >= e), ...lines].sort((a, b) => a.start - b.start));
          setLyricsState({ status: "done", language: null, range: { start: s, end: e } });
          return;
        }
        const fd = new FormData();
        fd.append("file", encodeWav(pcm, 16000), "clip.wav");
        const res = await fetch("/api/transcribe", { method: "POST", body: fd });
        const data = (await res.json().catch(() => ({}))) as { lines?: LyricLine[]; language?: string | null; error?: string; notConfigured?: boolean };
        if (seq !== transcribeSeq.current) return;
        if (res.status === 503 && data.notConfigured) {
          setLyricsState({ status: "unavailable" });
          return;
        }
        if (!res.ok) throw new Error(data.error ?? "Transcription failed.");
        const lines = shiftLyrics(data.lines ?? [], s);
        setLyrics((prev) => [...prev.filter((l) => l.end <= s || l.start >= e), ...lines].sort((a, b) => a.start - b.start));
        setLyricsState({ status: "done", language: data.language ?? null, range: { start: s, end: e } });
      } catch (err) {
        if (seq !== transcribeSeq.current) return;
        setLyricsState({ status: "error", message: err instanceof Error ? err.message : "Transcription failed.", range: { start: s, end: e } });
      }
    },
    [song, env.features.transcription],
  );

  useEffect(() => {
    if (!song || !analysis || lyricsEdited.current) return;
    if (lyricsState.status === "running" || lyricsState.status === "unavailable") return;
    if (!canTranscribe) {
      const id = requestAnimationFrame(() => setLyricsState({ status: "unavailable" }));
      return () => cancelAnimationFrame(id);
    }
    if ((lyricsState.status === "done" || lyricsState.status === "error") && lyricsState.range.start <= region.start + 0.5 && lyricsState.range.end >= region.end - 0.5) return;
    const id = setTimeout(() => void transcribe(region), 1200);
    return () => clearTimeout(id);
  }, [song, analysis, region, lyricsState, transcribe, canTranscribe]);

  // ---- Settings for generation ----
  const buildSettings = useCallback((): BatchSettings | null => {
    if (!song) return null;
    const seg = { start: Math.round(region.start * 1000) / 1000, end: Math.round(region.end * 1000) / 1000 };
    const D = seg.end - seg.start;
    const a = analysis;
    const rel = (x: number) => Math.round((x - seg.start) * 1000) / 1000;
    const segAnalysis: SegmentAnalysis = {
      bpm: a?.bpm ?? 120,
      beats: (a?.beats ?? []).filter((b) => b >= seg.start && b <= seg.end).map(rel),
      downbeats: (a?.downbeats ?? []).filter((b) => b >= seg.start && b <= seg.end).map(rel),
      energy: a
        ? Array.from(a.energy.slice(Math.floor(seg.start * a.energyRate), Math.ceil(seg.end * a.energyRate)), (v) => Math.round(v * 1000) / 1000)
        : [],
      lyrics: sliceLyrics(lyrics, seg.start, seg.end),
    };
    if (!segAnalysis.beats.length) for (let t = 0; t < D; t += 0.5) segAnalysis.beats.push(t);
    const clips = selectedClips(clipSel);
    return {
      segment: seg,
      collection: clipSel.collection,
      clipIds: clips.map((c) => c.id),
      captionStyles: vary.captionStyles,
      looks: vary.looks,
      framings: vary.framings,
      fonts: vary.fonts,
      pacing: vary.pacing,
      count: vary.count,
      aspect: vary.aspect,
      showLyrics: vary.showLyrics,
      clips,
      analysis: segAnalysis,
      songTitle: song.title,
    };
  }, [song, region, analysis, lyrics, clipSel, vary]);

  const sample = useMemo(() => {
    if (step !== 3) return null;
    const settings = buildSettings();
    return settings ? generateSpec({ settings, songId: "sample", audioUrl: "" }, sampleSeed * 104729) : null;
  }, [step, buildSettings, sampleSeed]);

  // ---- Generate + persist ----
  const saveLocal = async (settings: BatchSettings) => {
    if (!song) return;
    setGen({ status: "working", stage: "Saving on this device", progress: 0.6 });
    const songId = song.existing?.id ?? randomId("s");
    const file = song.file ?? new Blob([encodeWav(song.buffer.getChannelData(0), song.buffer.sampleRate)], { type: "audio/wav" });
    await localStore.putSong({
      id: songId,
      title: song.title,
      file,
      durationSec: song.buffer.duration,
      bpm: analysis?.bpm ?? null,
      beats: analysis?.beats ?? [],
      lyrics,
      lyricsLanguage: lyricsState.status === "done" ? lyricsState.language : null,
      createdAt: Date.now(),
    });
    const specs = generateBatch({ settings, songId, audioUrl: "" }, settings.count, randomSeed());
    const id = randomId();
    await localStore.putBatch({
      id,
      name: song.title,
      songId,
      settings,
      videos: specs.map((spec) => ({ id: newLocalVideoId(), spec })),
      createdAt: Date.now(),
    });
    router.push(`/batch/local-${id}`);
  };

  const generate = async (forceLocal = false) => {
    const settings = buildSettings();
    if (!song || !settings) return;
    player?.pause();
    setGen({ status: "working", stage: "Composing videos", progress: 0.1 });
    try {
      if (!env.canSave || forceLocal) return await saveLocal(settings);
      let songId = song.existing?.id;
      let audioUrl = song.existing?.audioUrl ?? "";
      if (!songId) {
        const file = song.file!;
        setGen({ status: "working", stage: "Uploading your song", progress: 0.15 });
        const blob = await uploadToBlob("songs", env.user!.id, file, file.name, (p) =>
          setGen({ status: "working", stage: "Uploading your song", progress: 0.15 + (p / 100) * 0.55 }),
        );
        audioUrl = blob.url;
        setGen({ status: "working", stage: "Saving song", progress: 0.75 });
        const d = await api<{ song: { id: string } }>("/api/songs", {
          method: "POST",
          json: {
            title: song.title.slice(0, 200) || "Untitled",
            audioUrl,
            durationSec: song.buffer.duration,
            sizeBytes: file.size,
            bpm: analysis?.bpm ?? null,
            beats: (analysis?.beats ?? []).slice(0, 20000),
            lyrics,
            lyricsLanguage: lyricsState.status === "done" ? lyricsState.language : null,
          },
        });
        songId = d.song.id;
        setSong((s) => (s ? { ...s, existing: { id: songId!, audioUrl } } : s));
      }
      setGen({ status: "working", stage: "Saving batch", progress: 0.85 });
      const specs = generateBatch({ settings, songId, audioUrl }, settings.count, randomSeed());
      const d = await api<{ batch: { id: string } }>("/api/batches", {
        method: "POST",
        json: { songId, name: song.title.slice(0, 120) || "Untitled", settings, specs },
      });
      router.push(`/batch/${d.batch.id}`);
    } catch (err) {
      const songLimit = err instanceof ApiError && err.upgrade;
      setGen({ status: "error", message: err instanceof Error ? err.message : "Something went wrong.", songLimit });
    }
  };

  const canNext = step === 0 ? !!song : step === 2 ? selectedClips(clipSel).length > 0 : true;

  if (!song) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-12 sm:py-20">
        <SongDropzone onFile={(f) => void loadFile(f)} loading={load.loading} error={load.error} />
        {!env.canSave && (
          <p className="mt-4 text-center text-xs text-muted">
            No account needed — batches are kept in this browser.{" "}
            {!env.user && (
              <Link href="/auth/login?redirect=/studio/new" className="underline">
                Sign in
              </Link>
            )}{" "}
            {!env.user && "to save them across devices."}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-24 pt-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Set it up once</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em] text-ink">New batch</h1>
        </div>
        <ol className="flex items-center gap-1 rounded-full border border-line/30 bg-card p-1">
          {STEPS.map((label, i) => (
            <li key={label}>
              <button
                type="button"
                onClick={() => i <= step + 1 && (i <= step || canNext) && setStep(i)}
                className={cx(
                  "flex items-center gap-2 rounded-full px-3 py-1.5 text-[13px] font-medium transition",
                  i === step ? "bg-ink text-white" : i < step ? "text-ink" : "text-muted",
                )}
              >
                <span
                  className={cx(
                    "flex h-5 w-5 items-center justify-center rounded-full text-[11px]",
                    i === step ? "bg-white/20" : i < step ? "bg-ink text-white" : "bg-card-2",
                  )}
                >
                  {i < step ? <Icon name="check" className="h-3 w-3" /> : i + 1}
                </span>
                <span className="hidden sm:inline">{label}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>

      <StepFade key={step}>
        {step === 0 && (
          <SongStep
            song={song}
            analysis={analysis}
            analyzing={analyzing}
            region={region}
            onRegion={(r) => {
              regionTouched.current = true;
              setRegion(r);
            }}
            onTitle={(title) => setSong((s) => (s ? { ...s, title } : s))}
            onReplace={() => {
              player?.pause();
              setSong(null);
              setLoad({ loading: false });
            }}
            player={player}
            playing={playing}
          />
        )}
        {step === 1 && (
          <LyricsStep
            lyrics={lyrics}
            region={region}
            state={lyricsState}
            analysis={analysis}
            showLyrics={vary.showLyrics}
            onShowLyrics={(v) => setVary((s) => ({ ...s, showLyrics: v }))}
            onChange={(lines) => {
              lyricsEdited.current = true;
              setLyrics(lines);
            }}
            onRetry={() => {
              lyricsEdited.current = false;
              void transcribe(region);
            }}
            canTranscribe={canTranscribe}
          />
        )}
        {step === 2 && <ClipsStep env={env} value={clipSel} onChange={setClipSel} />}
        {step === 3 && (
          <VaryStep
            env={env}
            value={vary}
            onChange={setVary}
            sample={sample}
            onShuffle={() => setSampleSeed((s) => s + 1)}
            player={player}
            playing={playing}
            onGenerate={() => void generate()}
            generating={gen.status === "working"}
          />
        )}
      </StepFade>

      {step < 3 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line/25 bg-bg/90 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3 text-xs text-muted">
              <StatusDot active={analyzing} done={!!analysis} label={analysis ? `${Math.round(analysis.bpm)} BPM` : "Beats"} />
              <StatusDot
                active={lyricsState.status === "running"}
                done={lyricsState.status === "done" || lyrics.length > 0}
                label={lyricsState.status === "unavailable" && !lyrics.length ? "Lyrics: paste" : "Lyrics"}
              />
            </div>
            <div className="flex gap-2">
              {step > 0 && <Button onClick={() => setStep(step - 1)}>Back</Button>}
              <Button variant="primary" disabled={!canNext} onClick={() => setStep(step + 1)}>
                Continue
              </Button>
            </div>
          </div>
        </div>
      )}

      <Modal open={gen.status !== "idle"} onClose={gen.status === "error" ? () => setGen({ status: "idle" }) : undefined}>
        {gen.status === "working" && (
          <div className="py-2 text-center">
            <RegenIcon spinning className="mx-auto h-10 w-10 text-ink" />
            <p className="mt-4 text-base font-semibold text-ink">{gen.stage}…</p>
            <ProgressBar value={gen.progress} className="mt-4" />
          </div>
        )}
        {gen.status === "error" && (
          <div>
            <Notice tone="error">{gen.message}</Notice>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              {gen.songLimit && (
                <Link href="/studio" className="inline-flex h-10 items-center rounded-full border border-line/60 bg-card px-5 text-sm font-medium">
                  Manage songs
                </Link>
              )}
              {gen.songLimit && (
                <Link href="/pricing" className="inline-flex h-10 items-center rounded-full border border-line/60 bg-card px-5 text-sm font-medium">
                  Upgrade
                </Link>
              )}
              <Button variant="primary" onClick={() => void generate(true)}>
                Keep it on this device
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function StatusDot({ active, done, label }: { active: boolean; done: boolean; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cx("h-2 w-2 rounded-full", active ? "animate-pulse bg-amber-500" : done ? "bg-emerald-500" : "bg-line")} />
      {label}
    </span>
  );
}

function StepFade({ children }: { children: React.ReactNode }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div className={cx("transition-all duration-300 ease-out", shown ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0")}>{children}</div>
  );
}
