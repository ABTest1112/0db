"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { LyricLine } from "@/lib/db/schema";
import type { VideoSpec } from "@/lib/studio/types";
import type { StudioEnv } from "@/lib/studio/env";
import {
  deleteBatch,
  getAudioBuffer,
  loadBatch,
  replaceVideo,
  replaceVideos,
  saveSongLyrics,
  saveSpecs,
  updateBatchSettings,
  type StudioBatch,
  type StudioVideo,
} from "@/lib/studio/repo";
import { generateForSettings, regenerateOne, type GenerateBase } from "@/lib/studio/engine/generate";
import { SegmentPlayer } from "@/lib/studio/engine/player";
import { packLookHint } from "@/lib/studio/packs";
import { randomSeed } from "@/lib/studio/prng";
import { useMessages } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { useExportQueue } from "../export-queue";
import { EditLyricsDrawer } from "../lyrics/edit-lyrics-drawer";
import type { PreviewAs } from "../preview/phone-overlay";
import { Notice, Spinner } from "../ui";
import { PillButton } from "./dialog";
import { GenerationSettingsModal } from "./generation-settings";
import { HookPopover } from "./hook-popover";
import { BIcon } from "./icons";
import { InlineEditor, type SaveState } from "./inline-editor";
import { isTypingTarget } from "./player-hooks";
import { presetStore } from "./presets";
import { BatchToolbar, type ViewMode } from "./toolbar";
import { BatchTour, shouldShowTour } from "./tour";
import { OneView, WallView } from "./wall";

function baseFor(batch: StudioBatch): GenerateBase {
  const packs = batch.settings.footage.filter((s) => s.type === "pack");
  return {
    songId: batch.song.id,
    audioUrl: batch.song.audioUrl ?? "",
    title: batch.settings.songTitle ?? batch.song.title,
    hints: packs.length === 1 && batch.settings.footage.length === 1 ? packLookHint(packs[0].packId) : undefined,
  };
}

export function BatchStudio({ id, env }: { id: string; env: StudioEnv }) {
  const m = useMessages("batch");
  const router = useRouter();
  const queue = useExportQueue();
  const [batch, setBatch] = useState<StudioBatch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [audio, setAudio] = useState<AudioBuffer | null>(null);
  const [player, setPlayer] = useState<SegmentPlayer | null>(null);
  const [audible, setAudible] = useState(false);
  const [view, setView] = useState<ViewMode>("wall");
  const [oneIndex, setOneIndex] = useState(0);
  const [previewAs, setPreviewAs] = useState<PreviewAs>("none");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [compare, setCompare] = useState(false);
  const [hook, setHook] = useState<{ videoId: string; anchor: HTMLElement } | null>(null);
  const [hookAll, setHookAll] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [toast, setToast] = useState<string | null>(null);

  const batchRef = useRef<StudioBatch | null>(null);
  const pending = useRef(new Map<string, VideoSpec>());
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    batchRef.current = batch;
  });

  const flash = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((t) => (t === msg ? null : t)), 3800);
  }, []);

  // ---- load ----
  useEffect(() => {
    let alive = true;
    loadBatch(id)
      .then((b) => {
        if (!alive) return;
        setBatch(b);
        if (shouldShowTour()) setTimeout(() => alive && setTourOpen(true), 700);
      })
      .catch((e) => alive && setError(e instanceof Error && e.message ? e.message : m.loadError));
    return () => {
      alive = false;
    };
  }, [id, m.loadError]);

  // ---- one shared clock for every tile ----
  const segKey = batch ? `${batch.id}:${batch.settings.segment.start}:${batch.settings.segment.end}` : "";
  useEffect(() => {
    const b = batchRef.current;
    if (!b) return;
    const p = new SegmentPlayer(null, b.settings.segment.start, b.settings.segment.end);
    p.play();
    let alive = true;
    getAudioBuffer(b)
      .then((buf) => {
        if (!alive) return;
        p.setBuffer(buf);
        setAudio(buf);
      })
      .catch(() => alive && flash(m.toast.audioError));
    const raf = requestAnimationFrame(() => setPlayer(p));
    const poll = setInterval(() => setAudible(p.audible), 500);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      clearInterval(poll);
      p.dispose();
    };
  }, [segKey, flash, m.toast.audioError]);

  const unlock = useCallback(() => {
    if (!player) return;
    void player.unlock().then(() => setAudible(player.audible));
  }, [player]);

  // ---- saving single-version edits (debounced) ----
  const flush = useCallback(async () => {
    const b = batchRef.current;
    if (!b || !pending.current.size) return;
    const updates = [...pending.current].map(([vid, spec]) => ({ id: vid, spec }));
    pending.current.clear();
    setSaveState("saving");
    try {
      await saveSpecs(b, updates);
      setSaveState("saved");
    } catch {
      setSaveState("error");
      flash(m.toast.saveError);
    }
  }, [flash, m.toast.saveError]);

  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      void flush();
    },
    [flush],
  );

  const setSpecs = useCallback(
    (updates: { id: string; spec: VideoSpec }[]) => {
      setBatch((b) => (b ? { ...b, videos: b.videos.map((v) => ({ ...v, spec: updates.find((u) => u.id === v.id)?.spec ?? v.spec })) } : b));
      for (const u of updates) pending.current.set(u.id, u.spec);
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => void flush(), 700);
    },
    [flush],
  );
  const onSpec = useCallback((vid: string, spec: VideoSpec) => setSpecs([{ id: vid, spec }]), [setSpecs]);

  // ---- batch actions ----
  const regenerateAll = async () => {
    if (!batch || regenerating) return;
    setRegenerating(true);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    pending.current.clear();
    try {
      const specs = generateForSettings(batch.settings, baseFor(batch), randomSeed());
      const videos = await replaceVideos(batch, specs);
      setBatch((b) => (b ? { ...b, videos } : b));
      setSelected(new Set());
      setEditingId(null);
      setOneIndex(0);
    } catch {
      flash(m.toast.regenError);
    } finally {
      setRegenerating(false);
    }
  };

  const newTake = async (v: StudioVideo) => {
    if (!batch || busy.has(v.id)) return;
    setBusy((s) => new Set(s).add(v.id));
    pending.current.delete(v.id);
    try {
      const spec = regenerateOne(batch.settings, baseFor(batch), randomSeed(), v.spec);
      const next = await replaceVideo(batch, v.id, spec);
      setBatch((b) => (b ? { ...b, videos: b.videos.map((x) => (x.id === v.id ? next : x)) } : b));
    } catch {
      flash(m.toast.regenError);
    } finally {
      setBusy((s) => {
        const n = new Set(s);
        n.delete(v.id);
        return n;
      });
    }
  };

  const saveSettings = async (settings: StudioBatch["settings"]) => {
    if (!batch) return;
    const next = await updateBatchSettings(batch, settings);
    setBatch((b) => (b ? { ...b, settings: next.settings } : b));
    presetStore(!!env.user && env.features.db)
      .save("recent", "recent", { settings: settings.generation, footage: settings.footage, clips: settings.clips })
      .catch(() => {});
    flash(m.toast.settingsSaved);
  };

  const saveLyrics = async (songLyrics: LyricLine[]) => {
    if (!batch) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    await flush();
    const next = await saveSongLyrics(batchRef.current ?? batch, songLyrics);
    setBatch(next);
    flash(m.toast.lyricsSaved);
  };

  const exportVideos = (list: StudioVideo[]) => {
    if (!batch || !list.length) return;
    void queue.enqueue(
      list.map((v) => ({ videoId: v.id, spec: v.spec, title: batch.name, index: Math.max(0, batch.videos.findIndex((x) => x.id === v.id)) })),
      { audioBuffer: audio, batchId: batch.id, local: batch.local },
    );
  };

  const toggleSelect = useCallback(
    (v: StudioVideo) =>
      setSelected((s) => {
        const n = new Set(s);
        if (n.has(v.id)) n.delete(v.id);
        else n.add(v.id);
        return n;
      }),
    [],
  );

  // ---- hook popover ----
  const hookVideo = hook && batch ? batch.videos.find((v) => v.id === hook.videoId) : undefined;
  const closeHook = () => {
    if (!batch || !hookVideo) return setHook(null);
    const text = hookVideo.spec.hook?.text.trim() ?? "";
    const value = text ? { ...hookVideo.spec.hook, text } : null;
    const targets = hookAll ? batch.videos : [hookVideo];
    setSpecs(targets.map((v) => ({ id: v.id, spec: { ...v.spec, hook: value } })));
    setHook(null);
    setHookAll(false);
  };
  const removeHook = () => {
    if (!batch || !hookVideo) return setHook(null);
    const targets = hookAll ? batch.videos : [hookVideo];
    setSpecs(targets.map((v) => ({ id: v.id, spec: { ...v.spec, hook: null } })));
    setHook(null);
    setHookAll(false);
  };

  // ---- keyboard: Space plays/pauses everything, Esc steps back out of panels ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || document.querySelector("[aria-modal]")) return;
      if (e.key === " " || e.code === "Space") {
        const el = e.target as HTMLElement | null;
        if (el?.closest("button,[role=button],a")) return;
        e.preventDefault();
        player?.toggle();
      } else if (e.key === "Escape" && !hook && editingId) {
        setEditingId(null);
        setCompare(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [player, hook, editingId]);

  if (error) {
    return (
      <div className="mx-auto w-full max-w-lg px-4 py-20">
        <Notice tone="error">{error}</Notice>
        <Link href="/" className="mt-4 inline-block text-sm font-medium text-ink underline">
          {m.backHome}
        </Link>
      </div>
    );
  }
  if (!batch) {
    return (
      <div className="flex flex-1 items-center justify-center py-32">
        <Spinner className="h-6 w-6 text-ink" />
      </div>
    );
  }

  const guest = batch.local || !env.user;
  // Batches made before v2 have no pacing label on any version.
  const legacy = batch.videos.length > 0 && batch.videos.every((v) => !v.spec.pacingLabel);
  const canRebuild = batch.settings.footage.length > 0 || batch.settings.clips.length > 0;
  const editing = editingId ? batch.videos.find((v) => v.id === editingId) : undefined;
  const tileActions = {
    onToggleSelect: toggleSelect,
    onExport: (v: StudioVideo) => exportVideos([v]),
    onHook: (v: StudioVideo, anchor: HTMLElement) => setHook({ videoId: v.id, anchor }),
    onEdit: (v: StudioVideo) => setEditingId(v.id),
    onNewTake: (v: StudioVideo) => void newTake(v),
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3 px-3 pb-6 pt-3 sm:px-5" onPointerDown={() => !audible && unlock()}>
      {guest && (
        <div className="flex flex-wrap items-center gap-3 rounded-[20px] border border-line/50 bg-card px-4 py-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card-2 text-ink">
            <BIcon name="lock" />
          </span>
          <p className="min-w-0 flex-1 text-[13px] leading-snug text-ink-2">{m.guest.text}</p>
          <Link
            href={`/auth/login?redirect=${encodeURIComponent(`/batch/${batch.id}`)}`}
            className="inline-flex h-9 items-center rounded-full bg-ink px-4 text-xs font-semibold uppercase tracking-[0.06em] text-white transition hover:bg-black"
          >
            {m.guest.signIn}
          </Link>
        </div>
      )}

      {legacy && (
        <div className="flex flex-wrap items-center gap-3 rounded-[20px] border border-amber-200 bg-amber-50 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-amber-900">{m.legacy.title}</p>
            <p className="text-xs text-amber-800">{canRebuild ? m.legacy.body : m.legacy.noFootage}</p>
          </div>
          {canRebuild && (
            <PillButton variant="black" onClick={() => void regenerateAll()} disabled={regenerating}>
              {m.legacy.regenerate}
            </PillButton>
          )}
          <PillButton
            onClick={async () => {
              if (!window.confirm(m.legacy.confirmDelete)) return;
              await deleteBatch(batch).catch(() => {});
              router.push("/");
            }}
          >
            {m.legacy.delete}
          </PillButton>
        </div>
      )}

      <div className="sticky top-0 z-30 -mx-1 rounded-b-[20px] bg-bg/90 px-1 py-1 backdrop-blur-md">
        <BatchToolbar
          player={player}
          audible={audible}
          onUnlock={unlock}
          view={view}
          onView={(v) => {
            setView(v);
            setEditingId(null);
            setCompare(false);
          }}
          regenerating={regenerating}
          onRegenerate={() => void regenerateAll()}
          onSettings={() => setSettingsOpen(true)}
          onEditLyrics={() => setLyricsOpen(true)}
          previewAs={previewAs}
          onPreviewAs={setPreviewAs}
          inline={!!editing}
          compare={compare}
          onCompare={() => setCompare((c) => !c)}
          selectedCount={selected.size}
          total={batch.videos.length}
          onSelectAll={() => setSelected(new Set(batch.videos.map((v) => v.id)))}
          onClear={() => setSelected(new Set())}
          onExport={() => exportVideos(batch.videos.filter((v) => selected.has(v.id)))}
        />
      </div>

      {editing ? (
        <InlineEditor
          batch={batch}
          videoId={editing.id}
          player={player}
          previewAs={previewAs}
          compare={compare}
          selected={selected}
          saveState={saveState}
          onToggleSelect={toggleSelect}
          onSwitch={setEditingId}
          onBack={() => {
            setEditingId(null);
            setCompare(false);
          }}
          onSpec={onSpec}
          onExport={(v) => exportVideos([v])}
          onOpenLyrics={() => setLyricsOpen(true)}
          onHook={tileActions.onHook}
        />
      ) : !batch.videos.length ? (
        <div className="flex flex-col items-center gap-4 rounded-[28px] border border-line/50 bg-card px-6 py-24 text-center">
          <p className="text-sm text-muted">{m.wall.empty}</p>
          <PillButton variant="black" onClick={() => void regenerateAll()} disabled={regenerating || !canRebuild}>
            {m.toolbar.regenerate}
          </PillButton>
        </div>
      ) : view === "wall" ? (
        <WallView videos={batch.videos} player={player} previewAs={previewAs} selected={selected} busy={busy} {...tileActions} />
      ) : (
        <OneView
          videos={batch.videos}
          player={player}
          previewAs={previewAs}
          selected={selected}
          busy={busy}
          index={oneIndex}
          onIndex={setOneIndex}
          {...tileActions}
        />
      )}

      {hook && hookVideo && (
        <HookPopover
          anchor={hook.anchor}
          label={fmt(m.wall.hookFor, { n: batch.videos.indexOf(hookVideo) + 1 })}
          value={hookVideo.spec.hook?.text ?? ""}
          onChange={(text) => onSpec(hookVideo.id, { ...hookVideo.spec, hook: { ...hookVideo.spec.hook, text } })}
          onRemove={removeHook}
          onDone={closeHook}
          applyAll={hookAll}
          onApplyAllChange={setHookAll}
        />
      )}

      <GenerationSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        batch={batch}
        remote={!!env.user && env.features.db}
        onSave={saveSettings}
      />

      <EditLyricsDrawer
        open={lyricsOpen}
        onClose={() => setLyricsOpen(false)}
        songLyrics={batch.song.lyrics}
        segment={batch.settings.segment}
        onSave={saveLyrics}
        audioBuffer={audio}
        language={batch.song.lyricsLanguage ?? batch.settings.generation.language}
      />

      <BatchTour open={tourOpen} onClose={() => setTourOpen(false)} />

      {toast && (
        <div role="status" className="fixed bottom-6 left-1/2 z-[80] -translate-x-1/2 rounded-full bg-ink px-5 py-2.5 text-sm text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
