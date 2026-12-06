"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ClipSource, VideoSpec } from "@/lib/studio/types";
import type { StudioEnv } from "@/lib/studio/env";
import type { LyricLine } from "@/lib/db/schema";
import { useMessages } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { duplicateAsProject, getAudioBuffer, loadVideo, saveSongLyrics, saveSpecs, type StudioBatch, type StudioVideo } from "@/lib/studio/repo";
import { computePeaks } from "@/lib/studio/audio/analyze";
import { SegmentPlayer } from "@/lib/studio/engine/player";
import { AssetManager } from "@/lib/studio/engine/assets";
import { applyLyricsToSpec } from "@/lib/studio/engine/edit";
import { resolveCaption } from "@/lib/studio/captions/presets";
import { saveMyFont } from "@/lib/studio/fonts/client";
import { useExportQueue } from "../export-queue";
import type { PreviewAs } from "../preview/phone-overlay";
import { StyleBuilder } from "../captions/style-builder";
import { EditLyricsDrawer } from "../lyrics/edit-lyrics-drawer";
import { cx, Icon, Notice, Spinner } from "../ui";
import { Panel, PillBtn } from "./controls";
import { cutAt, cycleFootage, moveBoundary, moveWord, type SnapMode } from "./ops";
import { PreviewPane, useFullscreen } from "./preview";
import { Scenes, splitWithFreshFootage } from "./scenes";
import { WorkCards } from "./side-panel";
import { EditorContext, useSpecHistory, type EditorCtx, type EditorMode, type Selection, type VideoTab } from "./state";
import { deleteSelection, Timeline } from "./timeline";
import { TopBar, type LayoutMode, type SaveStatus } from "./top-bar";
import { hasSeenTour, TourPrompt, Walkthrough } from "./walkthrough";

const MODE_KEY = "0db.editor.mode";
const LAYOUT_KEY = "0db.editor.layout";

const isV2 = (spec: VideoSpec | null | undefined) => !!spec && (spec as { version?: number }).version === 2;

function readPref<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key) as T | null;
    return v && allowed.includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
}
function writePref(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
  } catch {}
}

function useWide() {
  const sub = useCallback((cb: () => void) => {
    const mq = window.matchMedia("(min-width: 1280px)");
    mq.addEventListener("change", cb);
    return () => mq.removeEventListener("change", cb);
  }, []);
  return useSyncExternalStore(sub, () => window.matchMedia("(min-width: 1280px)").matches, () => false);
}

function dedupe(clips: ClipSource[]) {
  const seen = new Set<string>();
  return clips.filter((c) => c && !seen.has(c.id) && (seen.add(c.id), true));
}

// ---------- Loader ----------
export function Editor({ videoId, env }: { videoId: string; env: StudioEnv }) {
  const m = useMessages("editor");
  const [data, setData] = useState<{ batch: StudioBatch; video: StudioVideo } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [audio, setAudio] = useState<AudioBuffer | null>(null);
  const [audioState, setAudioState] = useState<"loading" | "ready" | "error">("loading");
  const [fontsReady, setFontsReady] = useState(false);
  const loadError = m.errors.load;

  useEffect(() => {
    let alive = true;
    loadVideo(videoId)
      .then((d) => {
        if (!alive) return;
        setData(d);
        if (!isV2(d.video.spec)) return;
        getAudioBuffer(d.batch)
          .then((buf) => {
            if (!alive) return;
            setAudio(buf);
            setAudioState("ready");
          })
          .catch(() => alive && setAudioState("error"));
      })
      .catch((e) => alive && setError(e instanceof Error && e.message ? e.message : loadError));
    void document.fonts?.ready.then(() => alive && setFontsReady(true));
    return () => {
      alive = false;
    };
  }, [videoId, loadError]);

  if (error) return <Message title={m.errors.title} body={error} href="/studio" cta={m.errors.back} />;
  if (data && !isV2(data.video.spec))
    return <Message title={m.errors.legacyTitle} body={m.errors.legacyBody} href={`/batch/${data.batch.id}`} cta={m.errors.back} />;

  const ready = !!data && audioState !== "loading" && fontsReady;
  const pct = !data ? 15 : audioState === "loading" ? 55 : fontsReady ? 100 : 90;

  return (
    <div className="relative flex min-h-full flex-1 flex-col">
      {data && <Workspace key={data.video.id} env={env} batch={data.batch} video={data.video} audio={audio} audioFailed={audioState === "error"} blurred={!ready} />}
      {!ready && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-bg/50 backdrop-blur-md" role="status" aria-live="polite">
          <div className="flex flex-col items-center gap-3 rounded-[24px] bg-card px-8 py-6 shadow-xl">
            <Ring pct={pct} />
            <p className="text-[13px] font-medium text-ink">{fmt(m.loading, { pct })}</p>
          </div>
        </div>
      )}
    </div>
  );
}

function Ring({ pct }: { pct: number }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 56 56" className="h-14 w-14 -rotate-90" aria-hidden>
      <circle cx="28" cy="28" r={r} fill="none" stroke="var(--color-card-2, #eef0f3)" strokeWidth="5" />
      <circle
        cx="28"
        cy="28"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - pct / 100)}
        className="text-ink transition-[stroke-dashoffset] duration-500"
      />
    </svg>
  );
}

function Message({ title, body, href, cta }: { title: string; body: string; href: string; cta: string }) {
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-24">
      <div className="rounded-[24px] border border-line/40 bg-card p-6">
        <h1 className="text-lg font-semibold tracking-tight text-ink">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-2">{body}</p>
        <Link
          href={href}
          className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-[11px] font-semibold uppercase tracking-[0.1em] text-white hover:bg-black"
        >
          <Icon name="back" className="h-3.5 w-3.5 rtl:rotate-180" />
          {cta}
        </Link>
      </div>
    </div>
  );
}

// ---------- Runtime (player + assets live for the page) ----------
type WorkspaceProps = { env: StudioEnv; batch: StudioBatch; video: StudioVideo; audio: AudioBuffer | null; audioFailed: boolean; blurred: boolean };

function Workspace(props: WorkspaceProps) {
  const { start, end } = props.video.spec.segment;
  const [rt, setRt] = useState<{ player: SegmentPlayer; assets: AssetManager } | null>(null);

  useEffect(() => {
    const player = new SegmentPlayer(null, start, end);
    const assets = new AssetManager("preview");
    const raf = requestAnimationFrame(() => setRt({ player, assets }));
    return () => {
      cancelAnimationFrame(raf);
      player.dispose();
      assets.dispose();
    };
  }, [start, end]);

  useEffect(() => {
    if (rt && props.audio) rt.player.setBuffer(props.audio);
  }, [rt, props.audio]);

  if (!rt) return null;
  return <EditorBody {...props} player={rt.player} assets={rt.assets} />;
}

// ---------- The editor ----------
function EditorBody({ env, batch, video, audio, audioFailed, blurred, player, assets }: WorkspaceProps & { player: SegmentPlayer; assets: AssetManager }) {
  const m = useMessages("editor");
  const router = useRouter();
  const { enqueue } = useExportQueue();
  const h = useSpecHistory(video.spec);
  const { spec, commit, live, end, undo, redo } = h;

  const [pool, setPool] = useState<ClipSource[]>(() => dedupe([...(video.spec.clips ?? []), ...(batch.settings.clips ?? [])]));
  const [selection, setSelection] = useState<Selection>(null);
  const [mode, setModeState] = useState<EditorMode>(() => readPref(MODE_KEY, ["simple", "advanced"] as const, "simple"));
  const [layout, setLayoutState] = useState<LayoutMode>(() => readPref(LAYOUT_KEY, ["classic", "cinema"] as const, "classic"));
  const [videoTab, setVideoTab] = useState<VideoTab>("footage");
  const [previewAs, setPreviewAs] = useState<PreviewAs>("none");
  const [maximized, setMaximized] = useState(false);
  const [snap, setSnap] = useState<SnapMode>("beats");
  const [builder, setBuilder] = useState<VideoSpec | null>(null);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [songLyrics, setSongLyrics] = useState<LyricLine[]>(batch.song.lyrics);
  const [prompt, setPrompt] = useState(() => !hasSeenTour());
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [project, setProject] = useState<"idle" | "saving" | "error">("idle");
  const wide = useWide();
  const fs = useFullscreen();

  const peaks = useMemo(() => (audio ? { data: computePeaks(audio, 256), rate: audio.sampleRate / 256 } : null), [audio]);

  const setMode = useCallback((next: EditorMode) => {
    setModeState(next);
    writePref(MODE_KEY, next);
  }, []);
  const setLayout = (next: LayoutMode) => {
    setLayoutState(next);
    writePref(LAYOUT_KEY, next);
  };
  const addToPool = useCallback((clips: ClipSource[]) => setPool((p) => dedupe([...p, ...clips])), []);
  const removeFromPool = useCallback((id: string) => setPool((p) => (p.length > 1 ? p.filter((c) => c.id !== id) : p)), []);

  // ----- Autosave -----
  const [savedSpec, setSavedSpec] = useState(video.spec);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "error">("idle");
  const chain = useRef<Promise<void>>(Promise.resolve());
  const dirty = spec !== savedSpec;

  const save = useCallback(
    (s: VideoSpec) => {
      setSaveState("saving");
      const run = chain.current.then(
        () => saveSpecs(batch, [{ id: video.id, spec: s }]),
      ).then(
        () => {
          setSavedSpec(s);
          setSaveState("idle");
        },
        () => setSaveState("error"),
      );
      chain.current = run;
      return run;
    },
    [batch, video.id],
  );

  useEffect(() => {
    if (!dirty || h.inGesture) return;
    const id = window.setTimeout(() => void save(spec), 900);
    return () => window.clearTimeout(id);
  }, [spec, dirty, h.inGesture, save]);

  const flush = useCallback(async () => {
    if (dirty) await save(spec);
    else await chain.current;
  }, [dirty, save, spec]);

  useEffect(() => {
    if (!dirty && saveState !== "saving") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, saveState]);

  const status: SaveStatus = saveState === "error" ? "error" : dirty || saveState === "saving" ? "saving" : "saved";

  // ----- Navigation helpers -----
  const focusCuts = useCallback(() => {
    setMode("advanced");
    requestAnimationFrame(() => document.getElementById("ed-timeline")?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }, [setMode]);
  const manageFootage = () => {
    setMode("advanced");
    setVideoTab("footage");
    setBuilder(null);
    setMaximized(false);
  };

  // ----- Custom lyric style builder -----
  const openCustom = () => setBuilder(spec);
  const cancelCustom = () => {
    if (builder && spec.caption !== builder.caption) {
      live({ ...spec, caption: builder.caption });
      end();
    }
    setBuilder(null);
  };

  // ----- Keyboard -----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (tourStep !== null || lyricsOpen) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest?.("input, textarea, select, [contenteditable='true']")) return;
      if (document.querySelector("[role='dialog'][aria-modal]")) return;
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      if (mod && k === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && k === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (mod || e.altKey) return;
      const t = player.time();
      switch (e.key) {
        case " ":
          e.preventDefault();
          player.toggle();
          break;
        case "s":
        case "S": {
          e.preventDefault();
          const i = spec.cuts.findIndex((c) => t > c.start && t < c.end);
          if (i >= 0) commit(splitWithFreshFootage(spec, i, t, pool));
          break;
        }
        case "Delete":
        case "Backspace":
          if (!selection) break;
          e.preventDefault();
          commit(deleteSelection(spec, selection));
          setSelection(null);
          break;
        case "ArrowUp":
        case "ArrowDown": {
          e.preventDefault();
          const i = selection?.type === "cut" ? selection.index : cutAt(spec, t);
          if (i >= 0) commit(cycleFootage(spec, i, pool, e.key === "ArrowUp" ? -1 : 1));
          break;
        }
        case "ArrowLeft":
        case "ArrowRight": {
          e.preventDefault();
          const dir = e.key === "ArrowLeft" ? -1 : 1;
          const beats = spec.beats ?? [];
          const beat = beats.length > 1 ? beats[1] - beats[0] : 0.5;
          const stepT = e.shiftKey ? beat : 1 / 30;
          if (selection?.type === "word") {
            const w = spec.lyrics[selection.li]?.words[selection.wi];
            if (w) commit(moveWord(spec, selection.li, selection.wi, w.start + dir * (e.shiftKey ? 0.25 : 0.05)));
          } else if (selection?.type === "marker" && spec.cuts[selection.index]) {
            commit(moveBoundary(spec, selection.index - 1, spec.cuts[selection.index].start + dir * stepT));
          } else player.seek(t + dir * stepT);
          break;
        }
        case "Escape":
          setSelection(null);
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tourStep, lyricsOpen, player, spec, pool, selection, commit, undo, redo]);

  // ----- Export / save as project -----
  const title = spec.title ?? fmt(m.top.titleDefault, { song: batch.song.title });

  const exportMp4 = async () => {
    player.pause();
    await flush().catch(() => {});
    const index = Math.max(0, batch.videos.findIndex((v) => v.id === video.id));
    await enqueue([{ videoId: video.id, spec, title, index }], { audioBuffer: audio, batchId: batch.id, local: batch.local });
  };

  const saveAsProject = async () => {
    setProject("saving");
    try {
      await flush();
      const current = { ...batch, videos: batch.videos.map((v) => (v.id === video.id ? { ...v, spec } : v)) };
      const copy = await duplicateAsProject(current, video.id, title);
      const first = copy.videos[0];
      if (!first) throw new Error("empty copy");
      router.push(`/editor/${encodeURIComponent(first.id)}`);
    } catch {
      setProject("error");
    }
  };

  // ----- Walkthrough -----
  const startTour = () => {
    setPrompt(false);
    if (builder) cancelCustom();
    setMaximized(false);
    setTourStep(0);
  };

  const ctx: EditorCtx = {
    env,
    batch,
    video,
    m,
    spec,
    commit,
    live,
    end,
    undo,
    redo,
    canUndo: h.canUndo,
    canRedo: h.canRedo,
    player,
    assets,
    audio,
    peaks,
    pool,
    addToPool,
    removeFromPool,
    selection,
    setSelection,
    mode,
    setMode,
    videoTab,
    setVideoTab,
    openLyrics: () => setLyricsOpen(true),
    focusCuts,
  };

  const cinema = wide && layout === "cinema";
  const scenes = mode === "simple" ? <Scenes onManageFootage={manageFootage} /> : null;
  const sampleText = spec.lyrics[0]?.text;

  return (
    <EditorContext.Provider value={ctx}>
      <div className={cx("flex min-h-full flex-1 flex-col transition-[filter]", blurred && "pointer-events-none select-none blur-md")} aria-hidden={blurred || undefined}>
        <TopBar layout={layout} onLayout={setLayout} wide={wide} onHelp={startTour} status={status} onRetrySave={() => void save(spec)} />
        {audioFailed && (
          <Notice tone="warn" className="mx-4 mb-3">
            {m.errors.audio}
          </Notice>
        )}

        <div
          className={cx(
            "grid flex-1 items-start gap-4 px-4 pb-4",
            !maximized && (cinema ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)]" : "lg:grid-cols-[minmax(0,1fr)_minmax(300px,0.52fr)]"),
          )}
        >
          {!maximized && (
            <div className="order-2 min-w-0 space-y-4 lg:order-1">
              {builder ? (
                <Panel>
                  <StyleBuilder
                    initial={resolveCaption(builder.caption)}
                    sampleText={sampleText}
                    onChange={(style) => live({ ...spec, caption: { custom: style } })}
                    onUse={(style) => {
                      commit({ ...spec, caption: { custom: style } });
                      setBuilder(null);
                    }}
                    onCancel={cancelCustom}
                    onSave={async (style, name) => {
                      await saveMyFont(name, style);
                    }}
                  />
                </Panel>
              ) : (
                <WorkCards stacked={cinema} onCustom={openCustom} />
              )}
              {scenes}
            </div>
          )}
          <div className={cx("order-1 min-w-0 lg:order-2", !maximized && "lg:sticky lg:top-4")}>
            <PreviewPane
              size={maximized ? "max" : cinema ? "cinema" : "classic"}
              previewAs={previewAs}
              onPreviewAs={setPreviewAs}
              maximized={maximized}
              onMaximize={() => setMaximized((v) => !v)}
              fs={fs}
            />
          </div>
          {maximized && <div className="order-3 min-w-0">{scenes}</div>}
          {mode === "advanced" && (
            <div className="order-3 min-w-0 lg:col-span-2">
              <Timeline
                previewAs={previewAs}
                onPreviewAs={setPreviewAs}
                maximized={maximized}
                onMaximize={() => setMaximized((v) => !v)}
                fs={fs}
                snap={snap}
                onSnap={setSnap}
              />
            </div>
          )}
        </div>

        <footer data-tour="footer" className="sticky bottom-0 z-30 flex flex-wrap items-center gap-3 border-t border-line/30 bg-bg/90 px-4 py-3 backdrop-blur">
          <PillBtn primary onClick={() => void saveAsProject()} disabled={project === "saving"} className="h-10 px-5">
            {project === "saving" && <Spinner className="h-3 w-3" />}
            {project === "saving" ? m.footer.savingProject : m.footer.saveAsProject}
          </PillBtn>
          {project === "error" && <span className="text-[12px] text-red-600">{m.footer.projectFailed}</span>}
          <p className="min-w-[200px] flex-1 text-center text-[11.5px] text-muted">{m.footer.note}</p>
          <PillBtn primary onClick={() => void exportMp4()} className="h-10 px-5">
            <Icon name="download" className="h-3.5 w-3.5" />
            {m.footer.export}
          </PillBtn>
        </footer>
      </div>

      <EditLyricsDrawer
        open={lyricsOpen}
        onClose={() => setLyricsOpen(false)}
        songLyrics={songLyrics}
        segment={spec.segment}
        audioBuffer={audio}
        language={batch.settings.generation?.language}
        onSave={async (lyrics) => {
          // Pass the live spec so the re-slice keeps this version's unsaved edits.
          const current = { ...batch, videos: batch.videos.map((v) => (v.id === video.id ? { ...v, spec } : v)) };
          const next = await saveSongLyrics(current, lyrics);
          setSongLyrics(lyrics);
          const sliced = next.videos.find((v) => v.id === video.id)?.spec.lyrics;
          if (sliced) commit(applyLyricsToSpec(spec, sliced));
        }}
      />

      {!blurred && prompt && tourStep === null && <TourPrompt onStart={startTour} onSkip={() => setPrompt(false)} />}
      {tourStep !== null && <Walkthrough step={tourStep} onStep={setTourStep} onClose={() => setTourStep(null)} />}
    </EditorContext.Provider>
  );
}
