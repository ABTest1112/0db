"use client";

import { useEffect, useRef, useState } from "react";
import type { ClipSource } from "@/lib/studio/types";
import type { StudioEnv } from "@/lib/studio/env";
import { fmt } from "@/lib/i18n/config";
import { api, uploadToBlob } from "@/lib/studio/repo";
import { localStore } from "@/lib/studio/local-store";
import { randomId } from "@/lib/studio/prng";
import { resolveClipUrl } from "@/lib/studio/clip-urls";
import { proceduralIdOf } from "@/lib/studio/engine/assets";
import { ClipThumb, ProceduralThumb } from "../previews";
import { PackBrowser } from "../packs/pack-browser";
import { cx, Icon, Modal, Notice, Spinner } from "../ui";
import { EdIcon, IconBtn, Label, PillBtn } from "./controls";
import { clipColor, clipLabel, DND_CLIP, fmtClock, removeClip, setOffsetForClip, withClips } from "./ops";
import { useEd } from "./state";

const MY_CLIPS = "My clips";
type Msgs = ReturnType<typeof useEd>["m"]["footage"];

async function probeVideo(file: File, m: Msgs) {
  const url = URL.createObjectURL(file);
  try {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.src = url;
    await new Promise<void>((resolve, reject) => {
      v.onloadedmetadata = () => resolve();
      v.onerror = () => reject(new Error(fmt(m.cantPlay, { name: file.name })));
    });
    return { duration: v.duration || 0, width: v.videoWidth, height: v.videoHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Own footage: signed-in accounts upload to storage, guests keep clips in this browser.
async function addOwnClips(files: File[], env: StudioEnv, m: Msgs, onStatus: (s: string) => void) {
  const clips: ClipSource[] = [];
  const errors: string[] = [];
  for (const file of files) {
    if (!file.type.startsWith("video/")) {
      errors.push(fmt(m.notVideo, { name: file.name }));
      continue;
    }
    try {
      onStatus(fmt(m.adding, { name: file.name }));
      const meta = await probeVideo(file, m);
      const name = file.name.replace(/\.[^.]+$/, "");
      if (env.canSave && env.user) {
        const blob = await uploadToBlob("clips", env.user.id, file, file.name, (p) =>
          onStatus(fmt(m.uploading, { name: file.name, pct: Math.round(p) })),
        );
        const d = await api<{ clip: { id: string } }>("/api/clips", {
          method: "POST",
          json: { collection: MY_CLIPS, url: blob.url, durationSec: meta.duration, width: meta.width, height: meta.height, sizeBytes: file.size },
        });
        clips.push({ id: `clip:${d.clip.id}`, url: blob.url, durationSec: meta.duration, width: meta.width, height: meta.height, kind: "upload", name });
      } else {
        const id = randomId();
        await localStore.putClip({ id, collection: MY_CLIPS, name, blob: file, durationSec: meta.duration, width: meta.width, height: meta.height, createdAt: Date.now() });
        clips.push({ id: `local:${id}`, url: "", durationSec: meta.duration, width: meta.width, height: meta.height, kind: "local", name });
      }
    } catch (err) {
      errors.push(err instanceof Error && err.message ? err.message : fmt(m.failed, { name: file.name }));
    }
  }
  return { clips, errors };
}

async function fetchPackClips(packId: string): Promise<ClipSource[]> {
  const res = await fetch(`/api/packs/${encodeURIComponent(packId)}`, { credentials: "same-origin" });
  if (!res.ok) throw new Error(String(res.status));
  const data = (await res.json()) as { clips?: ClipSource[]; pack?: { clips?: ClipSource[] } };
  const list = data.clips ?? data.pack?.clips ?? [];
  return list.filter((c) => c && typeof c.id === "string");
}

// A still of the clip at `time` (procedural clips animate instead).
export function OffsetPreview({ clip, time }: { clip: ClipSource; time: number }) {
  const proc = proceduralIdOf(clip.id, clip);
  const ref = useRef<HTMLVideoElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (proc) return;
    let alive = true;
    resolveClipUrl(clip).then(
      (u) => alive && setUrl(u),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [clip, proc]);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const seek = () => {
      v.currentTime = Math.min(time, Math.max(0, (v.duration || time) - 0.05));
    };
    if (v.readyState >= 1) seek();
    else v.addEventListener("loadedmetadata", seek, { once: true });
  }, [time, url]);
  if (proc) return <ProceduralThumb clipId={proc} />;
  if (!url) return <span className="block h-full w-full bg-black" />;
  return <video ref={ref} src={url} muted playsInline preload="auto" className="block h-full w-full bg-black object-cover" />;
}

export function FootagePanel() {
  const { m, spec, commit, live, end, pool, addToPool, removeFromPool, env } = useEd();
  const [menu, setMenu] = useState(false);
  const [packsOpen, setPacksOpen] = useState(false);
  const [packs, setPacks] = useState<string[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [trim, setTrim] = useState<{ id: string; offset: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const add = (clips: ClipSource[]) => {
    if (!clips.length) return;
    addToPool(clips);
    commit(withClips(spec, clips));
  };

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setErrors([]);
    const out = await addOwnClips(Array.from(files), env, m.footage, setStatus);
    setStatus(null);
    setErrors(out.errors);
    add(out.clips);
  };

  const togglePack = async (packId: string) => {
    if (packs.includes(packId) || packs.length >= 3) return;
    setPacks((p) => [...p, packId]);
    try {
      add(await fetchPackClips(packId));
    } catch {
      setPacks((p) => p.filter((x) => x !== packId));
      setErrors([m.footage.packFailed]);
    }
  };

  const uses = (id: string) => spec.cuts.filter((c) => c.clipId === id).length;

  return (
    <div className="space-y-3">
      <div className="relative flex items-center justify-between gap-2">
        <Label className="mb-0">{m.video.tabs.footage}</Label>
        <IconBtn label={m.footage.add} onClick={() => setMenu((v) => !v)} active={menu}>
          <Icon name="plus" />
        </IconBtn>
        {menu && <div aria-hidden className="fixed inset-0 z-10" onClick={() => setMenu(false)} />}
        {menu && (
          <div className="absolute end-0 top-10 z-20 w-64 rounded-2xl border border-line/40 bg-card p-1.5 shadow-xl">
            <button
              type="button"
              onClick={() => {
                setMenu(false);
                input.current?.click();
              }}
              className="block w-full rounded-xl px-3 py-2 text-start hover:bg-card-3"
            >
              <span className="block text-[13px] font-medium text-ink">{m.footage.upload}</span>
              <span className="block text-[11.5px] text-muted">{m.footage.uploadHint}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMenu(false);
                setPacksOpen(true);
              }}
              className="block w-full rounded-xl px-3 py-2 text-start hover:bg-card-3"
            >
              <span className="block text-[13px] font-medium text-ink">{m.footage.fromPack}</span>
              <span className="block text-[11.5px] text-muted">{m.footage.fromPackHint}</span>
            </button>
          </div>
        )}
        <input
          ref={input}
          type="file"
          accept="video/*"
          multiple
          hidden
          onChange={(e) => {
            void onFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {status && (
        <p className="flex items-center gap-2 text-[12px] text-muted">
          <Spinner className="h-3 w-3" /> {status}
        </p>
      )}
      {errors.map((e) => (
        <Notice key={e} tone="error" className="py-2 text-[12px]">
          {e}
        </Notice>
      ))}

      <ul className="max-h-[340px] space-y-2 overflow-y-auto pe-1">
        {pool.map((clip, i) => {
          const color = clipColor(pool, clip.id);
          const name = clipLabel(clip, i, m.footage.clipFallback);
          const n = uses(clip.id);
          const editing = trim?.id === clip.id;
          return (
            <li key={clip.id} className="rounded-2xl border border-line/40 bg-card p-2">
              <div className="flex items-center gap-2.5">
                <span className="relative block h-12 w-9 shrink-0 overflow-hidden rounded-lg bg-black" style={{ boxShadow: `0 0 0 2px ${color}` }}>
                  {editing ? <OffsetPreview clip={clip} time={trim.offset} /> : <ClipThumb clip={clip} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-ink" dir="auto">
                    {name}
                  </span>
                  <span className="block text-[11px] tabular-nums text-muted">
                    {fmtClock(clip.durationSec)}
                    {n > 0 && <> · {fmt(m.footage.inUse, { n })}</>}
                  </span>
                </span>
                <IconBtn
                  label={m.footage.edit}
                  active={editing}
                  onClick={() => setTrim(editing ? null : { id: clip.id, offset: spec.cuts.find((c) => c.clipId === clip.id)?.clipOffset ?? 0 })}
                  className="h-7 w-7"
                >
                  <EdIcon name="pencil" className="h-3.5 w-3.5" />
                </IconBtn>
                <IconBtn
                  label={pool.length <= 1 ? m.footage.lastClip : m.footage.delete}
                  disabled={pool.length <= 1}
                  onClick={() => {
                    commit(removeClip(spec, clip.id, pool));
                    removeFromPool(clip.id);
                  }}
                  className="h-7 w-7"
                >
                  <Icon name="trash" className="h-3.5 w-3.5" />
                </IconBtn>
              </div>
              {editing && (
                <div className="mt-2 rounded-xl bg-card-3 p-2.5">
                  <p className="mb-1 text-[11px] text-muted">{m.footage.trimHint}</p>
                  <label className="block">
                    <span className="mb-1 flex justify-between text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">
                      {m.footage.trimTitle}
                      <span className="font-mono tabular-nums text-ink">{fmtClock(trim.offset, true)}</span>
                    </span>
                    <input
                      type="range"
                      dir="ltr"
                      min={0}
                      max={Math.max(0, clip.durationSec - 0.2)}
                      step={0.05}
                      value={trim.offset}
                      onChange={(e) => {
                        const offset = Number(e.target.value);
                        setTrim({ id: clip.id, offset });
                        if (n > 0) live(setOffsetForClip(spec, clip.id, offset));
                      }}
                      className="w-full accent-[#191a1e]"
                    />
                  </label>
                  <div className="mt-2 flex justify-end gap-2">
                    <PillBtn
                      onClick={() => {
                        setTrim(null);
                        end();
                      }}
                    >
                      {m.footage.apply}
                    </PillBtn>
                  </div>
                </div>
              )}
              <div
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(DND_CLIP, clip.id);
                  e.dataTransfer.effectAllowed = "copy";
                }}
                className="mt-2 flex h-5 cursor-grab items-center justify-center rounded-md text-[9.5px] font-semibold uppercase tracking-[0.12em] text-white active:cursor-grabbing"
                style={{ background: color }}
              >
                {m.footage.dragHint}
              </div>
            </li>
          );
        })}
      </ul>

      <Modal open={packsOpen} onClose={() => setPacksOpen(false)} title={m.footage.packTitle} className="max-w-5xl!">
        <div className={cx("max-h-[65vh] overflow-y-auto")}>
          <PackBrowser selected={packs} max={3} onToggle={(id) => void togglePack(id)} onBack={() => setPacksOpen(false)} />
        </div>
        <div className="mt-4 flex justify-end">
          <PillBtn primary onClick={() => setPacksOpen(false)}>
            {m.footage.packDone}
          </PillBtn>
        </div>
      </Modal>
    </div>
  );
}
