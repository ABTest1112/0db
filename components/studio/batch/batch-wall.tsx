"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { VideoSpec } from "@/lib/studio/types";
import type { StudioEnv } from "@/lib/studio/env";
import {
  addVideos,
  deleteBatch,
  deleteVideo,
  loadBatch,
  loadSongAudio,
  renameBatch,
  saveSpecs,
  type StudioBatch,
  type StudioVideo,
} from "@/lib/studio/repo";
import { generateBatch, generateSpec, type GenerateInput } from "@/lib/studio/engine/generate";
import { SegmentPlayer } from "@/lib/studio/engine/player";
import { fontRegistry } from "@/lib/studio/fonts/registry";
import { randomSeed } from "@/lib/studio/prng";
import { fetchRemaining } from "@/lib/studio/export-flow";
import { SpecCanvas } from "../previews";
import { SafeZoneOverlay } from "../safe-zone";
import { ExportDialog, useExporter } from "../export-dialog";
import { Button, cx, Icon, Notice, RegenIcon, Segmented, Spinner } from "../ui";

function usePlayer(player: SegmentPlayer | null) {
  const sub = useCallback((cb: () => void) => (player ? player.subscribe(cb) : () => {}), [player]);
  const playing = useSyncExternalStore(sub, () => !!player?.playing, () => false);
  const muted = useSyncExternalStore(sub, () => !!player?.muted, () => false);
  const loop = useSyncExternalStore(sub, () => player?.loop ?? true, () => true);
  return { playing, muted, loop };
}

function inputFor(batch: StudioBatch, fallback?: VideoSpec): GenerateInput {
  const settings = batch.settings.analysis
    ? batch.settings
    : { ...batch.settings, analysis: { bpm: batch.song.bpm ?? 120, beats: fallback?.beats ?? [], downbeats: [], energy: [], lyrics: fallback?.lyrics ?? [] } };
  return { settings, songId: batch.song.id, audioUrl: batch.song.audioUrl ?? "" };
}

export function BatchWall({ id, env }: { id: string; env: StudioEnv }) {
  const router = useRouter();
  const [batch, setBatch] = useState<StudioBatch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [player, setPlayer] = useState<SegmentPlayer | null>(null);
  const { playing, muted, loop } = usePlayer(player);
  const [audible, setAudible] = useState(false);
  const [filter, setFilter] = useState<"all" | "kept">("all");
  const [safe, setSafe] = useState(false);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [regenAll, setRegenAll] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    loadBatch(id)
      .then((b) => {
        if (!alive) return;
        setBatch(b);
        if (env.user) void fontRegistry.loadUserFonts();
        void fontRegistry.ensure([...new Set(b.videos.map((v) => v.spec.font))]);
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : "Couldn't load this batch."));
    fetchRemaining(env).then((n) => alive && setRemaining(n));
    return () => {
      alive = false;
    };
  }, [id, env]);

  // One shared audio clock for every tile.
  const segKey = batch ? `${batch.id}:${batch.settings.segment.start}:${batch.settings.segment.end}` : "";
  useEffect(() => {
    if (!batch) return;
    const p = new SegmentPlayer(null, batch.settings.segment.start, batch.settings.segment.end);
    p.play();
    let alive = true;
    loadSongAudio(batch)
      .then((buf) => alive && p.setBuffer(buf))
      .catch((e) => alive && setAudioError(e instanceof Error ? e.message : "Couldn't load the audio."));
    const raf = requestAnimationFrame(() => setPlayer(p));
    const poll = setInterval(() => setAudible(p.audible), 500);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      clearInterval(poll);
      p.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segKey]);

  const getAudio = useCallback(() => (batch ? loadSongAudio(batch) : Promise.resolve(null)), [batch]);
  const onExported = useCallback(
    (videoId: string, exportUrl: string | null) =>
      exportUrl && setBatch((b) => (b ? { ...b, videos: b.videos.map((v) => (v.id === videoId ? { ...v, exportUrl } : v)) } : b)),
    [],
  );
  const exporter = useExporter(env, batch, getAudio, setRemaining, onExported);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((t) => (t === msg ? null : t)), 3500);
  };

  const mark = (ids: string[], on: boolean) =>
    setBusy((s) => {
      const n = new Set(s);
      for (const i of ids) if (on) n.add(i);
      else n.delete(i);
      return n;
    });

  const replaceSpecs = (updates: { id: string; spec: VideoSpec }[]) =>
    setBatch((b) =>
      b
        ? {
            ...b,
            videos: b.videos.map((v) => {
              const u = updates.find((x) => x.id === v.id);
              return u ? { ...v, spec: u.spec } : v;
            }),
          }
        : b,
    );

  const persist = async (updates: { id: string; spec: VideoSpec }[], prev: StudioVideo[]) => {
    replaceSpecs(updates);
    try {
      await saveSpecs(batch!, updates);
    } catch (e) {
      replaceSpecs(prev.map((v) => ({ id: v.id, spec: v.spec })));
      flash(e instanceof Error ? e.message : "Couldn't save that change.");
    }
  };

  const toggleKeep = (v: StudioVideo) => void persist([{ id: v.id, spec: { ...v.spec, kept: !v.spec.kept } }], [v]);

  const regenerateOne = async (v: StudioVideo) => {
    if (!batch) return;
    mark([v.id], true);
    const spec = generateSpec(inputFor(batch, v.spec), randomSeed());
    await persist([{ id: v.id, spec }], [v]);
    mark([v.id], false);
  };

  const regenerateAll = async () => {
    if (!batch) return;
    const targets = batch.videos.filter((v) => !v.spec.kept);
    if (!targets.length) return flash("Everything is kept. Un-keep a video to regenerate it.");
    setRegenAll(true);
    mark(
      targets.map((t) => t.id),
      true,
    );
    const specs = generateBatch(inputFor(batch, targets[0].spec), targets.length, randomSeed());
    await persist(
      targets.map((t, i) => ({ id: t.id, spec: specs[i] })),
      targets,
    );
    mark(
      targets.map((t) => t.id),
      false,
    );
    setRegenAll(false);
  };

  const addMore = async () => {
    if (!batch) return;
    setRegenAll(true);
    try {
      const specs = generateBatch(inputFor(batch, batch.videos[0]?.spec), 6, randomSeed());
      const added = await addVideos(batch, specs);
      setBatch((b) => (b ? { ...b, videos: [...b.videos, ...added] } : b));
    } catch (e) {
      flash(e instanceof Error ? e.message : "Couldn't add videos.");
    }
    setRegenAll(false);
  };

  const remove = async (v: StudioVideo) => {
    if (!batch) return;
    setBatch((b) => (b ? { ...b, videos: b.videos.filter((x) => x.id !== v.id) } : b));
    try {
      await deleteVideo(batch, v.id);
    } catch (e) {
      setBatch((b) => (b ? { ...b, videos: [...b.videos, v] } : b));
      flash(e instanceof Error ? e.message : "Couldn't delete that video.");
    }
  };

  const visible = useMemo(() => (batch ? (filter === "kept" ? batch.videos.filter((v) => v.spec.kept) : batch.videos) : []), [batch, filter]);
  const kept = batch?.videos.filter((v) => v.spec.kept) ?? [];

  if (error) {
    return (
      <div className="mx-auto w-full max-w-lg px-4 py-20">
        <Notice tone="error">{error}</Notice>
        <div className="mt-4 flex gap-2">
          <Link href="/studio" className="text-sm font-medium underline">
            Back to the Studio
          </Link>
        </div>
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

  const aspectClass = batch.settings.aspect === "1:1" ? "aspect-square" : batch.settings.aspect === "4:5" ? "aspect-[4/5]" : "aspect-[9/16]";

  return (
    <div className="flex flex-1 flex-col" onPointerDown={() => void player?.unlock().then(() => setAudible(!!player?.audible))}>
      <div className="sticky top-14 z-30 border-b border-line/25 bg-bg/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              Keep the ones that land{batch.local && " · on this device"}
            </p>
            <div className="flex items-baseline gap-2">
              <input
                defaultValue={batch.name}
                key={batch.name}
                maxLength={120}
                aria-label="Batch name"
                onBlur={(e) => {
                  const name = e.target.value.trim();
                  if (name && name !== batch.name) {
                    setBatch({ ...batch, name });
                    renameBatch(batch, name).catch(() => flash("Couldn't rename the batch."));
                  }
                }}
                onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                className="min-w-0 max-w-[50vw] truncate bg-transparent text-xl font-semibold tracking-tight text-ink outline-none"
              />
              <span className="hidden truncate text-sm text-muted sm:inline">♫ {batch.song.title}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="primary" onClick={() => player?.toggle()} aria-label={playing ? "Pause all" : "Play all"}>
              <Icon name={playing ? "pause" : "play"} />
            </Button>
            <Button
              size="sm"
              onClick={() => {
                if (!audible) {
                  void player?.unlock();
                  player?.setMuted(false);
                } else player?.setMuted(!muted);
              }}
              aria-label={muted || !audible ? "Unmute" : "Mute"}
            >
              <Icon name={muted || !audible ? "mute" : "volume"} />
              {!audible && !muted && <span className="hidden sm:inline">Tap for sound</span>}
            </Button>
            <Button size="sm" onClick={() => player?.setLoop(!loop)} className={cx(loop && "border-ink")} aria-label="Loop">
              <Icon name="loop" />
            </Button>
            <Button size="sm" onClick={() => setSafe(!safe)} className={cx(safe && "border-ink")} title="Show the TikTok UI overlay">
              <Icon name="phone" /> <span className="hidden md:inline">App view</span>
            </Button>
            <Segmented
              value={filter}
              onChange={setFilter}
              options={[
                { id: "all", label: `All ${batch.videos.length}` },
                { id: "kept", label: `Kept ${kept.length}` },
              ]}
            />
            <Button size="sm" onClick={regenerateAll} disabled={regenAll}>
              <RegenIcon spinning={regenAll} /> Regenerate
            </Button>
            <Button size="sm" variant="primary" disabled={!kept.length || exporter.state.running} onClick={() => void exporter.start(kept)}>
              <Icon name="download" /> Export kept{kept.length ? ` (${kept.length})` : ""}
            </Button>
          </div>
        </div>
        {(audioError || remaining !== null) && (
          <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3 px-4 pb-2 text-xs text-muted sm:px-6">
            <span>{audioError && <span className="text-red-600">{audioError}</span>}</span>
            {remaining !== null && (
              <span>
                {remaining} export{remaining === 1 ? "" : "s"} left{env.user ? " this month" : " as a guest"}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 sm:px-6">
        {!visible.length ? (
          <div className="py-24 text-center text-sm text-muted">
            {filter === "kept" ? "Tap the heart on the videos worth posting." : "No videos left in this batch."}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
            {visible.map((v) => (
              <Tile
                key={v.id}
                video={v}
                n={batch.videos.indexOf(v) + 1}
                aspectClass={aspectClass}
                player={player}
                safe={safe}
                title={batch.song.title}
                busy={busy.has(v.id)}
                onKeep={() => toggleKeep(v)}
                onRegenerate={() => void regenerateOne(v)}
                onEdit={() => router.push(`/editor/${v.id}`)}
                onExport={() => void exporter.start([v])}
                onDelete={() => void remove(v)}
              />
            ))}
          </div>
        )}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button onClick={addMore} disabled={regenAll}>
            <Icon name="plus" /> Add 6 more
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              if (!confirm("Delete this whole batch?")) return;
              try {
                await deleteBatch(batch.id);
                router.push("/studio");
              } catch (e) {
                flash(e instanceof Error ? e.message : "Couldn't delete the batch.");
              }
            }}
          >
            Delete batch
          </Button>
        </div>
      </div>

      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-5 py-2.5 text-sm text-white shadow-lg">{toast}</div>
      )}
      <ExportDialog state={exporter.state} onCancel={exporter.cancel} onClose={exporter.close} />
    </div>
  );
}

function Tile({
  video,
  n,
  aspectClass,
  player,
  safe,
  title,
  busy,
  onKeep,
  onRegenerate,
  onEdit,
  onExport,
  onDelete,
}: {
  video: StudioVideo;
  n: number;
  aspectClass: string;
  player: SegmentPlayer | null;
  safe: boolean;
  title: string;
  busy: boolean;
  onKeep: () => void;
  onRegenerate: () => void;
  onEdit: () => void;
  onExport: () => void;
  onDelete: () => void;
}) {
  const kept = !!video.spec.kept;
  return (
    <div className={cx("group relative overflow-hidden rounded-[18px] bg-black shadow-sm ring-offset-2 ring-offset-bg", aspectClass, kept && "ring-2 ring-ink")}>
      <SpecCanvas spec={video.spec} getTime={() => player?.time() ?? 0} isPlaying={() => !!player?.playing} maxWidth={360} />
      {safe && <SafeZoneOverlay title={title} compact />}
      {busy && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/40">
          <RegenIcon spinning className="h-8 w-8 text-white" />
        </div>
      )}
      <span className="absolute left-2 top-2 rounded-full bg-black/45 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur">{n}</span>
      <button
        type="button"
        onClick={onKeep}
        aria-label={kept ? "Unkeep" : "Keep"}
        className={cx(
          "absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full backdrop-blur transition",
          kept ? "bg-white text-red-500" : "bg-black/40 text-white opacity-0 group-hover:opacity-100 focus:opacity-100",
        )}
      >
        <Icon name={kept ? "heartFill" : "heart"} />
      </button>
      <div className="absolute inset-x-2 bottom-2 flex justify-center gap-1.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
        {(
          [
            ["Regenerate", onRegenerate, null],
            ["Edit", onEdit, "edit"],
            ["Export", onExport, "download"],
            ["Delete", onDelete, "trash"],
          ] as const
        ).map(([label, fn, icon]) => (
          <button
            key={label}
            type="button"
            title={label}
            aria-label={label}
            onClick={fn}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-ink shadow transition hover:bg-white"
          >
            {icon ? <Icon name={icon} /> : <RegenIcon />}
          </button>
        ))}
      </div>
      {video.exportUrl && (
        <span className="absolute bottom-2 left-2 rounded-full bg-emerald-500/90 px-2 py-0.5 text-[10px] font-medium text-white group-hover:hidden">Exported</span>
      )}
    </div>
  );
}
