"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { cx } from "@/components/studio/ui";
import { fmt } from "@/lib/i18n/config";
import { useMessages } from "@/lib/i18n/client";
import { formatTime } from "@/lib/studio/audio/analyze";
import { resolveClipUrl } from "@/lib/studio/clip-urls";
import { MY_CLIPS } from "@/lib/studio/clips/collections";
import { localStore } from "@/lib/studio/local-store";
import { invalidateOwnSets, saveOwnSet, serverClipSource } from "@/lib/studio/packs/client";
import { randomId } from "@/lib/studio/prng";
import { api, uploadToBlob } from "@/lib/studio/repo";
import type { ClipSource } from "@/lib/studio/types";
import { ArrowEnd, Close, Upload } from "./icons";
import { pillSecondary } from "./ui";

const VIDEO_EXT = /\.(mp4|m4v|mov|webm)$/i;
export const ACCEPTED_VIDEO = "video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm";

async function probeVideo(file: File): Promise<{ duration: number; width: number; height: number } | null> {
  const url = URL.createObjectURL(file);
  try {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.src = url;
    const ok = await new Promise<boolean>((resolve) => {
      v.onloadedmetadata = () => resolve(true);
      v.onerror = () => resolve(false);
    });
    return ok ? { duration: v.duration || 0, width: v.videoWidth, height: v.videoHeight } : null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

type Props = {
  remote: boolean; // upload to the account (signed in + storage) or keep in this browser
  userId: string | null;
  clips: ClipSource[];
  setClips: Dispatch<SetStateAction<ClipSource[]>>;
  onToPacks: () => void;
};

export function OwnFootage({ remote, userId, clips, setClips, onToPacks }: Props) {
  const m = useMessages("setup").own;
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [setName, setSetName] = useState("");
  const [saved, setSaved] = useState<string | null>(null);

  const addFiles = async (files: File[]) => {
    setError(null);
    setSaved(null);
    for (const file of files) {
      if (!file.type.startsWith("video/") && !VIDEO_EXT.test(file.name)) {
        setError(fmt(m.notVideo, { name: file.name }));
        continue;
      }
      try {
        setBusy(fmt(m.adding, { name: file.name }));
        const meta = await probeVideo(file);
        if (!meta) {
          setError(fmt(m.cantPlay, { name: file.name }));
          continue;
        }
        let clip: ClipSource;
        if (remote && userId) {
          const blob = await uploadToBlob("clips", userId, file, file.name, (pct) =>
            setBusy(fmt(m.uploading, { name: file.name, pct: Math.round(pct) })),
          );
          const d = await api<{ clip: Parameters<typeof serverClipSource>[0] }>("/api/clips", {
            method: "POST",
            json: { collection: MY_CLIPS, url: blob.url, durationSec: meta.duration, width: meta.width, height: meta.height, sizeBytes: file.size },
          });
          clip = serverClipSource(d.clip, file.name);
        } else {
          const id = randomId();
          await localStore.putClip({
            id,
            collection: MY_CLIPS,
            name: file.name,
            blob: file,
            durationSec: meta.duration,
            width: meta.width,
            height: meta.height,
            createdAt: Date.now(),
          });
          clip = { id: `local:${id}`, url: "", durationSec: meta.duration, width: meta.width, height: meta.height, kind: "local", name: file.name };
        }
        setClips((prev) => [...prev, clip]);
      } catch (err) {
        setError(err instanceof Error && err.message ? err.message : fmt(m.failed, { name: file.name }));
      }
    }
    setBusy(null);
  };

  const remove = async (c: ClipSource) => {
    setError(null);
    try {
      if (c.id.startsWith("clip:")) await api(`/api/clips/${c.id.slice(5)}`, { method: "DELETE" });
      else if (c.id.startsWith("local:")) await localStore.deleteClip(c.id.slice(6));
      invalidateOwnSets();
      setClips((prev) => prev.filter((x) => x.id !== c.id));
    } catch {
      setError(m.removeFailed);
    }
  };

  const saveSet = async () => {
    const name = setName.trim().slice(0, 80);
    if (!name || !clips.length) return;
    try {
      await saveOwnSet(remote, clips.map((c) => c.id), name);
      setSaved(fmt(m.savedSet, { name }));
    } catch {
      setError(m.saveFailed);
    }
  };

  return (
    <div>
      <div
        onDragEnter={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void addFiles(Array.from(e.dataTransfer.files ?? []));
        }}
        className={cx(
          "flex flex-col items-center justify-center rounded-2xl border border-dashed px-4 py-7 text-center transition",
          dragging ? "border-ink bg-card-3" : "border-line/80 bg-card-2/60",
        )}
      >
        <Upload className="size-5 text-muted" />
        <p className="mt-2 text-sm font-medium text-ink">{m.drop}</p>
        <p className="mt-0.5 text-xs text-muted">{m.formats}</p>
        <button type="button" onClick={() => input.current?.click()} disabled={!!busy} className={cx(pillSecondary, "mt-4 h-9")}>
          {busy ? <span className="size-3.5 animate-spin rounded-full border-2 border-line border-t-ink" aria-hidden /> : null}
          {clips.length ? m.addMore : m.choose}
        </button>
        <input
          ref={input}
          type="file"
          accept={ACCEPTED_VIDEO}
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (files.length) void addFiles(files);
          }}
        />
      </div>

      <p className="mt-2 text-xs text-muted">{remote ? m.accountNote : m.localNote}</p>
      {busy && (
        <p className="mt-2 text-xs text-ink-2" role="status">
          {busy}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </p>
      )}

      {clips.length > 0 && (
        <>
          <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
            {clips.map((c) => (
              <li key={c.id} className="group relative aspect-[9/16] overflow-hidden rounded-xl bg-card-2">
                <ClipThumb clip={c} />
                <span dir="ltr" className="absolute bottom-1.5 end-1.5 rounded-full bg-black/55 px-1.5 py-px font-mono text-[10px] text-white">
                  {formatTime(c.durationSec)}
                </span>
                <button
                  type="button"
                  onClick={() => void remove(c)}
                  aria-label={m.remove}
                  title={m.remove}
                  className="absolute end-1.5 top-1.5 inline-flex size-6 items-center justify-center rounded-full bg-white/90 text-ink shadow transition hover:bg-white"
                >
                  <Close className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
          <form
            className="mt-4 flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void saveSet();
            }}
          >
            <label className="sr-only" htmlFor="own-set-name">
              {m.setLabel}
            </label>
            <input
              id="own-set-name"
              value={setName}
              onChange={(e) => setSetName(e.target.value)}
              placeholder={m.setPlaceholder}
              maxLength={80}
              className="h-9 min-w-0 flex-1 rounded-full border border-line/60 bg-card px-4 text-sm outline-none placeholder:text-placeholder focus:border-line-strong"
            />
            <button type="submit" disabled={!setName.trim()} className={cx(pillSecondary, "h-9")} title={m.setLabel}>
              {m.saveSet}
            </button>
          </form>
          {saved && (
            <p role="status" className="mt-2 text-xs text-emerald-700">
              {saved}
            </p>
          )}
        </>
      )}

      <button
        type="button"
        onClick={onToPacks}
        className="mt-5 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-2 transition hover:text-ink"
      >
        {m.toPacks}
        <ArrowEnd className="size-3.5 rtl:-scale-x-100" />
      </button>
    </div>
  );
}

function ClipThumb({ clip }: { clip: ClipSource }) {
  const [src, setSrc] = useState<string | null>(clip.url || null);
  useEffect(() => {
    if (clip.url) return;
    let alive = true;
    resolveClipUrl(clip)
      .then((u) => alive && setSrc(u))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [clip]);
  if (!src) return null;
  return (
    <video
      src={`${src}#t=0.5`}
      muted
      playsInline
      preload="metadata"
      className="size-full object-cover"
      onMouseEnter={(e) => void e.currentTarget.play().catch(() => {})}
      onMouseLeave={(e) => e.currentTarget.pause()}
    />
  );
}
