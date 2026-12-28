"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { cx } from "@/components/studio/ui";
import type { Region } from "@/components/studio/waveform";
import type { LyricLine } from "@/lib/db/schema";
import { fmt } from "@/lib/i18n/config";
import { useLocale, useMessages } from "@/lib/i18n/client";
import { analyzeBuffer, computePeaks, decodeAudio, encodeWav, fetchAudio, mostEnergeticWindow, toMono } from "@/lib/studio/audio/analyze";
import type { AudioAnalysis } from "@/lib/studio/audio/dsp";
import { browserLanguage, SongTranscriber } from "@/lib/studio/audio/transcriber";
import { resolveClipUrl } from "@/lib/studio/clip-urls";
import { generateForSettings } from "@/lib/studio/engine/generate";
import { SegmentPlayer } from "@/lib/studio/engine/player";
import type { StudioEnv } from "@/lib/studio/env";
import { localStore } from "@/lib/studio/local-store";
import { sliceLyrics } from "@/lib/studio/lyrics";
import { getPack, OWN_SET_PREFIX, packLookHint } from "@/lib/studio/packs";
import { listOwnSets, resolveFootage } from "@/lib/studio/packs/client";
import { randomId, randomSeed } from "@/lib/studio/prng";
import {
  api,
  ApiError,
  createLocalBatch,
  createServerBatch,
  getClientEnv,
  primeAudioBuffer,
  uploadToBlob,
} from "@/lib/studio/repo";
import { DEFAULT_GENERATION, type BatchSettings, type ClipSource, type SegmentAnalysis } from "@/lib/studio/types";
import { FootageStep, type FootageView } from "./footage-step";
import { ArrowEnd, Check, ChevronStart } from "./icons";
import { ProgressOverlay, type ClipPrep, type MakingState } from "./progress-overlay";
import { SongStep, type LoadedSong } from "./song-step";
import { pillPrimary, pillSecondary } from "./ui";

export type FlowSource = { kind: "file"; file: File } | { kind: "local"; songId: string } | { kind: "server"; songId: string };

type SongMeta = {
  serverId?: string;
  audioUrl?: string;
  localId?: string;
  lyrics?: LyricLine[]; // already-known song lyrics (skip transcription)
  lyricsLanguage?: string | null;
};

const DEFAULT_LEN = 20;
const MAX_FILE = 200 * 1024 * 1024;
const PREP_CLIPS = 12;
// In-browser Whisper can stall (blocked model download, flaky WebGPU); never hold the batch hostage to it.
const LYRICS_STALL_MS = 20_000;
const LYRICS_MAX_MS = 120_000;
const round3 = (x: number) => Math.round(x * 1000) / 1000;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Resolves true once the range is transcribed, false if it stops making progress or takes too long.
function waitForLyrics(tr: SongTranscriber, seg: Region): Promise<boolean> {
  return new Promise((resolve) => {
    let stall: ReturnType<typeof setTimeout> | undefined;
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(stall);
      clearTimeout(cap);
      off();
      resolve(ok);
    };
    const arm = () => {
      clearTimeout(stall);
      stall = setTimeout(() => finish(false), LYRICS_STALL_MS);
    };
    const cap = setTimeout(() => finish(false), LYRICS_MAX_MS);
    const off = tr.subscribe(arm);
    arm();
    void tr.waitFor(seg).then(() => finish(true));
  });
}

function titleFromName(name: string) {
  return name.replace(/\.[a-z0-9]+$/i, "").replace(/[_]+/g, " ").trim() || "Untitled";
}

function fallbackAnalysis(buffer: AudioBuffer): AudioAnalysis {
  const beats: number[] = [];
  for (let t = 0; t < buffer.duration; t += 0.5) beats.push(round3(t));
  return { bpm: 120, beats, downbeats: beats.filter((_, i) => i % 4 === 0), energy: new Float32Array(0), energyRate: 10, duration: buffer.duration };
}

function makeTranscriber(buffer: AudioBuffer, language: string, env: StudioEnv | null, locale: string, focus: Region) {
  const tr = new SongTranscriber(
    buffer,
    {
      language: language === "auto" ? null : language,
      server: !!env?.features.transcription,
      browserLanguage: browserLanguage(language, locale),
    },
    focus,
  );
  tr.start();
  return tr;
}

function segmentAnalysis(a: AudioAnalysis, seg: Region, lyrics: LyricLine[]): SegmentAnalysis {
  const rel = (x: number) => round3(x - seg.start);
  const inside = (x: number) => x >= seg.start && x <= seg.end;
  const out: SegmentAnalysis = {
    bpm: Math.round(a.bpm * 100) / 100,
    beats: a.beats.filter(inside).map(rel),
    downbeats: a.downbeats.filter(inside).map(rel),
    energy: Array.from(a.energy.slice(Math.floor(seg.start * a.energyRate), Math.ceil(seg.end * a.energyRate)), (v) => round3(Math.min(1, Math.max(0, v)))),
    lyrics: sliceLyrics(lyrics, seg.start, seg.end),
  };
  if (!out.beats.length) for (let t = 0; t < seg.end - seg.start; t += 0.5) out.beats.push(round3(t));
  return out;
}

// Warm the browser cache for a clip and return a playable URL (for the live thumbnail).
async function prepareClip(c: ClipSource): Promise<string | null> {
  if (c.id.startsWith("proc:")) {
    await wait(90);
    return null;
  }
  const src = c.id.startsWith("local:") ? await resolveClipUrl(c).catch(() => null) : c.url;
  if (!src) return null;
  await new Promise<void>((resolve) => {
    const v = document.createElement("video");
    const done = () => {
      clearTimeout(timer);
      v.removeAttribute("src");
      v.load();
      resolve();
    };
    const timer = setTimeout(done, 6000);
    v.muted = true;
    v.preload = "auto";
    v.onloadeddata = done;
    v.onerror = done;
    v.src = src;
  });
  return src;
}

function usePlaying(player: SegmentPlayer | null) {
  return useSyncExternalStore(
    useCallback((cb: () => void) => (player ? player.subscribe(cb) : () => {}), [player]),
    () => !!player?.playing,
    () => false,
  );
}

function useTranscriberState(tr: SongTranscriber | null) {
  return useSyncExternalStore(
    useCallback((cb: () => void) => (tr ? tr.subscribe(cb) : () => {}), [tr]),
    () => tr?.state ?? null,
    () => null,
  );
}

export function SetupFlow({ source, env: envProp, onExit }: { source: FlowSource; env?: StudioEnv | null; onExit: () => void }) {
  const m = useMessages("setup");
  const locale = useLocale();
  const router = useRouter();

  const [env, setEnv] = useState<StudioEnv | null>(envProp ?? null);
  const [song, setSong] = useState<LoadedSong | null>(null);
  const [meta, setMeta] = useState<SongMeta>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AudioAnalysis | null>(null);
  const [region, setRegion] = useState<Region>({ start: 0, end: DEFAULT_LEN });
  const [zoom, setZoom] = useState(1);
  const [language, setLanguage] = useState("auto");
  const [player, setPlayer] = useState<SegmentPlayer | null>(null);
  const [transcriber, setTranscriber] = useState<SongTranscriber | null>(null);
  const [step, setStep] = useState(0);
  const [view, setView] = useState<FootageView>("choose");
  const [ownClips, setOwnClips] = useState<ClipSource[]>([]);
  const [packIds, setPackIds] = useState<string[]>([]);
  const [setSizes, setSetSizes] = useState<Record<string, number>>({});
  const [making, setMaking] = useState<MakingState | null>(null);
  const [clipPrep, setClipPrep] = useState<ClipPrep | null>(null);

  // Stable holder for things the async load and the event handlers share.
  const live = useRef({ player: null as SegmentPlayer | null, tr: null as SongTranscriber | null, regionTouched: false, analysis: null as Promise<AudioAnalysis> | null });

  const playing = usePlaying(player);
  const trState = useTranscriberState(transcriber);

  // ---- Load the song as soon as the flow opens; transcription starts right after decoding ----
  useEffect(() => {
    const l = live.current;
    let alive = true;
    (async () => {
      try {
        const e = envProp ?? (await getClientEnv().catch(() => null));
        if (!alive) return;
        setEnv(e);
        let buffer: AudioBuffer;
        let loaded: Omit<LoadedSong, "buffer" | "peaks" | "peakRate">;
        let known: SongMeta = {};
        if (source.kind === "file") {
          if (source.file.size > MAX_FILE) throw new Error(m.song.tooBig);
          buffer = await decodeAudio(source.file).catch(() => {
            throw new Error(m.song.readError);
          });
          loaded = { title: titleFromName(source.file.name), fileName: source.file.name, file: source.file };
        } else if (source.kind === "local") {
          const s = await localStore.getSong(source.songId);
          if (!s) throw new Error(m.song.loadError);
          buffer = await decodeAudio(s.file);
          loaded = { title: s.title, fileName: s.title, file: s.file };
          known = { localId: s.id, lyrics: s.lyrics, lyricsLanguage: s.lyricsLanguage };
        } else {
          const d = await api<{ song: { id: string; title: string; audioUrl: string; lyrics: LyricLine[] | null; lyricsLanguage: string | null } }>(
            `/api/songs/${encodeURIComponent(source.songId)}`,
          );
          buffer = await fetchAudio(d.song.audioUrl);
          loaded = { title: d.song.title, fileName: d.song.title, file: null };
          known = { serverId: d.song.id, audioUrl: d.song.audioUrl, lyrics: d.song.lyrics ?? [], lyricsLanguage: d.song.lyricsLanguage };
        }
        if (!alive) return;

        const bucket = 256;
        const len = Math.min(DEFAULT_LEN, buffer.duration);
        const guess = Math.max(0, Math.min(buffer.duration - len, buffer.duration * 0.3));
        const r = { start: guess, end: guess + len };
        setSong({ ...loaded, buffer, peaks: computePeaks(buffer, bucket), peakRate: buffer.sampleRate / bucket });
        setMeta(known);
        setRegion(r);
        const p = new SegmentPlayer(buffer, r.start, r.end);
        l.player = p;
        setPlayer(p);
        if (!known.lyrics?.length) {
          const tr = makeTranscriber(buffer, "auto", e, locale, r);
          l.tr = tr;
          setTranscriber(tr);
        }
        l.analysis = analyzeBuffer(buffer)
          .catch(() => fallbackAnalysis(buffer))
          .then((a) => {
            if (alive) {
              setAnalysis(a);
              if (!l.regionTouched) {
                const s = mostEnergeticWindow(a, len);
                const nr = { start: s, end: s + len };
                setRegion(nr);
                l.player?.setSegment(nr.start, nr.end);
                l.tr?.focus(nr);
              }
            }
            return a;
          });
      } catch (err) {
        if (alive) setLoadError(err instanceof Error && err.message ? err.message : m.song.loadError);
      }
    })();
    return () => {
      alive = false;
      l.player?.dispose();
      l.tr?.dispose();
      l.player = null;
      l.tr = null;
    };
  }, [source, envProp, locale, m]);

  const onRegion = (r: Region, done: boolean) => {
    live.current.regionTouched = true;
    setRegion(r);
    player?.setSegment(r.start, r.end);
    if (done) transcriber?.focus(r);
  };

  const onLanguage = (l: string) => {
    setLanguage(l);
    if (!song || meta.lyrics?.length) return;
    live.current.tr?.dispose();
    const tr = makeTranscriber(song.buffer, l, env, locale, region);
    live.current.tr = tr;
    setTranscriber(tr);
  };

  const exit = () => {
    player?.pause();
    onExit();
  };

  const remote = !!env?.canSave;

  const togglePack = (id: string) => {
    setPackIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
    if (id.startsWith(OWN_SET_PREFIX) && setSizes[id] == null) {
      listOwnSets(remote)
        .then((sets) => setSetSizes(Object.fromEntries(sets.map((s) => [s.id, s.clips.length]))))
        .catch(() => {});
    }
  };

  const clipCount =
    ownClips.length + packIds.reduce((n, id) => n + (id.startsWith(OWN_SET_PREFIX) ? (setSizes[id] ?? 0) : (getPack(id)?.clipCount ?? 0)), 0);

  // ---- Make my batch ----
  const make = async (forceLocal = false) => {
    if (!song || making?.phase === "steps" || making?.phase === "editor") return;
    player?.pause();
    const seg = { start: round3(region.start), end: round3(region.end) };
    const l = live.current;
    try {
      setClipPrep(null);
      setMaking({ phase: "steps", step: 0, frac: 0.4 });
      // Footage warms up alongside the beat and lyric steps, like the original.
      const footageJob = (async () => {
        const r = await resolveFootage(packIds, { remote, ownClips });
        const prep = r.clips.slice(0, PREP_CLIPS);
        const ready: ClipPrep["items"] = [];
        setClipPrep({ ready: 0, total: prep.length, items: [] });
        await Promise.all(
          prep.map(async (c) => {
            const src = await prepareClip(c);
            ready.push({ clip: c, src });
            setClipPrep({ ready: ready.length, total: prep.length, items: [...ready] });
          }),
        );
        return r;
      })();
      footageJob.catch(() => {});
      await wait(220);
      setMaking({ phase: "steps", step: 1, frac: 0.2 });
      const a = (await l.analysis) ?? fallbackAnalysis(song.buffer);
      setMaking({ phase: "steps", step: 1, frac: 1 });
      await wait(160);

      let lyricsAll: LyricLine[] = meta.lyrics ?? [];
      let lyricsLanguage: string | null = meta.lyricsLanguage ?? null;
      let lyricsLate = false;
      const tr = l.tr;
      if (tr && !meta.lyrics?.length) {
        tr.focus(seg);
        const update = () =>
          setMaking({
            phase: "steps",
            step: 2,
            frac: tr.progressFor(seg),
            detail:
              tr.state.phase === "downloading" && tr.state.modelPct != null && tr.state.modelPct < 100
                ? fmt(m.progress.model, { pct: Math.round(tr.state.modelPct) })
                : null,
          });
        update();
        const off = tr.subscribe(update);
        lyricsLate = !(await waitForLyrics(tr, seg));
        off();
        lyricsAll = tr.state.lines;
        lyricsLanguage = tr.state.language;
      }
      setMaking({ phase: "steps", step: 2, frac: 1 });

      setMaking({ phase: "steps", step: 3, frac: 0.3, detail: lyricsLate ? m.progress.lyricsLater : null });
      const { footage, clips } = await footageJob;
      if (!clips.length) throw new Error(m.progress.noClips);
      setMaking({ phase: "steps", step: 3, frac: 1, detail: lyricsLate ? m.progress.lyricsLater : null });

      setMaking({ phase: "editor", frac: 0 });
      const settings: BatchSettings = {
        version: 2,
        segment: seg,
        footage,
        clips,
        generation: { ...DEFAULT_GENERATION, language },
        analysis: segmentAnalysis(a, seg, lyricsAll),
        songTitle: song.title,
      };
      const title = song.title.slice(0, 200) || "Untitled";
      const songLyrics = lyricsAll.slice(0, 800);
      // A single scene pack may carry its own look (grain, VHS, grade).
      const hints = packIds.length === 1 && !ownClips.length ? packLookHint(packIds[0]) : undefined;

      if (remote && !forceLocal && env?.user) {
        let songId = meta.serverId;
        let audioUrl = meta.audioUrl;
        if (!songId || !audioUrl) {
          const file = song.file ?? encodeWav(toMono(song.buffer), song.buffer.sampleRate);
          const blob = await uploadToBlob("songs", env.user.id, file, song.fileName, (pct) =>
            setMaking({ phase: "editor", frac: (pct / 100) * 0.6, detail: fmt(m.progress.uploading, { pct: Math.round(pct) }) }),
          );
          const d = await api<{ song: { id: string } }>("/api/songs", {
            method: "POST",
            json: {
              title,
              audioUrl: blob.url,
              durationSec: song.buffer.duration,
              sizeBytes: file.size,
              bpm: a.bpm || null,
              beats: a.beats.slice(0, 20000),
              lyrics: songLyrics,
              lyricsLanguage,
            },
          });
          songId = d.song.id;
          audioUrl = blob.url;
          const saved = { serverId: songId, audioUrl };
          setMeta((cur) => ({ ...cur, ...saved }));
        } else if (!meta.lyrics?.length && songLyrics.length) {
          await api(`/api/songs/${songId}`, { method: "PATCH", json: { lyrics: songLyrics, lyricsLanguage } }).catch(() => {});
        }
        setMaking({ phase: "editor", frac: 0.7 });
        const specs = generateForSettings(settings, { songId, audioUrl, title, hints }, randomSeed());
        const id = await createServerBatch({ songId, name: title, settings, specs });
        primeAudioBuffer({ local: false, songId, audioUrl }, song.buffer);
        setMaking({ phase: "editor", frac: 1 });
        router.push(`/batch/${id}`);
      } else {
        const songId = meta.localId ?? randomId("s");
        const file = song.file ?? encodeWav(toMono(song.buffer), song.buffer.sampleRate);
        setMaking({ phase: "editor", frac: 0.4 });
        const specs = generateForSettings(settings, { songId, audioUrl: "", title, hints }, randomSeed());
        const id = await createLocalBatch({
          song: {
            id: songId,
            title,
            file,
            durationSec: song.buffer.duration,
            bpm: a.bpm || null,
            beats: a.beats,
            lyrics: songLyrics,
            lyricsLanguage,
          },
          name: title,
          settings,
          specs,
        });
        primeAudioBuffer({ local: true, songId, audioUrl: null }, song.buffer);
        setMaking({ phase: "editor", frac: 1 });
        router.push(`/batch/${id}`);
      }
    } catch (err) {
      const upgrade = err instanceof ApiError && err.upgrade;
      setMaking({
        phase: "error",
        message: err instanceof Error && err.message ? err.message : m.progress.failed,
        upgrade,
        canKeepLocal: remote && !forceLocal,
      });
    }
  };

  const overlay = making ? (
    <ProgressOverlay
      state={making}
      clips={clipPrep}
      onClose={() => setMaking(null)}
      onRetry={() => void make()}
      onKeepLocal={() => void make(true)}
    />
  ) : null;

  return (
    <div className="mx-auto w-full max-w-[760px]">
      <Stepper step={step} canGoNext={!!song} onStep={(s) => !making && setStep(s)} />
      <StepFade key={step}>
        {step === 0 ? (
          <>
            <SongStep
              song={song}
              loading={!song && !loadError}
              error={loadError}
              analysis={analysis}
              region={region}
              onRegion={onRegion}
              player={player}
              playing={playing}
              zoom={zoom}
              onZoom={setZoom}
              language={language}
              onLanguage={onLanguage}
              lyrics={trState}
              onRemove={exit}
            />
            <NavRow
              back={{ label: m.nav.back, onClick: exit }}
              next={{
                label: m.nav.next,
                onClick: () => {
                  player?.pause();
                  setStep(1);
                },
                disabled: !song,
              }}
            />
          </>
        ) : (
          <>
            <FootageStep
              view={view}
              onView={setView}
              remote={remote}
              userId={env?.user?.id ?? null}
              ownClips={ownClips}
              setOwnClips={setOwnClips}
              packIds={packIds}
              onTogglePack={togglePack}
              clipCount={clipCount}
              onMake={() => void make()}
              busy={making?.phase === "steps" || making?.phase === "editor"}
              overlay={overlay}
            />
            <NavRow back={{ label: m.nav.back, onClick: () => !making && setStep(0) }} />
          </>
        )}
      </StepFade>
    </div>
  );
}

function Stepper({ step, canGoNext, onStep }: { step: number; canGoNext: boolean; onStep: (s: number) => void }) {
  const m = useMessages("setup").steps;
  const items = [m.song, m.collections];
  return (
    <nav aria-label={m.label} className="mb-5 flex justify-center">
      <ol className="inline-flex items-center gap-1 rounded-full border border-line/50 bg-card p-1 shadow-sm">
        {items.map((label, i) => {
          const done = i < step;
          const current = i === step;
          return (
            <li key={label}>
              <button
                type="button"
                onClick={() => onStep(i)}
                disabled={i > step && !canGoNext}
                aria-current={current ? "step" : undefined}
                className={cx(
                  "flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition disabled:cursor-not-allowed",
                  current ? "bg-ink text-white" : "text-ink-2 hover:text-ink",
                )}
              >
                <span
                  className={cx(
                    "flex size-5 items-center justify-center rounded-full text-[11px] font-semibold",
                    current ? "bg-white/20" : done ? "bg-emerald-600 text-white" : "bg-card-2 text-muted",
                  )}
                >
                  {done ? <Check className="size-3" aria-label={m.done} /> : i + 1}
                </span>
                {label}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function NavRow({
  back,
  next,
}: {
  back: { label: string; onClick: () => void };
  next?: { label: string; onClick: () => void; disabled?: boolean };
}) {
  return (
    <div className="mt-4 flex items-center justify-between gap-3">
      <button type="button" className={pillSecondary} onClick={back.onClick}>
        <ChevronStart className="size-4 rtl:-scale-x-100" />
        {back.label}
      </button>
      {next && (
        <button type="button" className={pillPrimary} onClick={next.onClick} disabled={next.disabled}>
          {next.label}
          <ArrowEnd className="size-4 rtl:-scale-x-100" />
        </button>
      )}
    </div>
  );
}

function StepFade({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div className={cx("transition-all duration-300 ease-out motion-reduce:transition-none", shown ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0")}>
      {children}
    </div>
  );
}
