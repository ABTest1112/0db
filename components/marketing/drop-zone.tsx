"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { hasFlowHost, openFlow } from "@/components/home-flow/store";
import { useMessages } from "@/lib/i18n/client";
import { localStore } from "@/lib/studio/local-store";
import { ACCEPTED_AUDIO, savePendingSong } from "@/lib/studio/pending-upload";
import { getClientEnv } from "@/lib/studio/repo";

const AUDIO_EXT = /\.(mp3|wav|flac|m4a|aac|ogg)$/i;

function isAudio(file: File) {
  return file.type.startsWith("audio/") || AUDIO_EXT.test(file.name);
}

type Resume = { songId: string; batchId: string | null };

// Guests keep one song in this browser for 7 days; offer it back instead of a fresh drop zone.
function useResumable(enabled: boolean) {
  const [resume, setResume] = useState<Resume | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    (async () => {
      const env = await getClientEnv().catch(() => null);
      if (env?.user) return;
      const r = await localStore.resumable().catch(() => null);
      if (alive && r) setResume({ songId: r.song.id, batchId: r.batch?.id ?? null });
    })();
    return () => {
      alive = false;
    };
  }, [enabled]);
  return [resume, setResume] as const;
}

export function DropZone({
  variant = "hero",
  id,
  onFile,
}: {
  variant?: "hero" | "cta";
  id?: string;
  onFile?: (file: File) => void; // handle the song in place (e.g. /studio/new) instead of the home hero
}) {
  const m = useMessages("setup");
  const t = m.drop;
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resume, setResume] = useResumable(variant === "hero" && !onFile);

  async function accept(file: File | undefined) {
    if (!file || busy) return;
    if (!isAudio(file)) {
      setError(t.notAudio);
      return;
    }
    setError(null);
    if (onFile) return onFile(file);
    if (hasFlowHost()) return openFlow({ kind: "file", file });
    // No inline flow on this page: hand the file to /studio/new.
    setBusy(true);
    try {
      await savePendingSong(file);
      router.push("/studio/new");
    } catch {
      setBusy(false);
      setError(t.cantRead);
    }
  }

  async function startFresh() {
    setBusy(true);
    try {
      await localStore.clearAll();
    } catch {}
    setBusy(false);
    setResume(null);
  }

  function pickUp(r: Resume) {
    if (r.batchId) {
      setBusy(true);
      router.push(`/batch/local-${r.batchId}`);
    } else openFlow({ kind: "local", songId: r.songId });
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    void accept(e.dataTransfer.files?.[0]);
  }

  if (resume) {
    const r = m.resume;
    return (
      <div
        id={id}
        className="scroll-mt-28 rounded-[22px] border border-line/40 bg-card px-6 py-7 text-center shadow-[0_1px_2px_rgba(25,26,30,0.05),0_18px_40px_-24px_rgba(25,26,30,0.35)] sm:px-8"
      >
        <h2 className="text-lg font-semibold tracking-tight text-ink">{r.title}</h2>
        <p className="mx-auto mt-2 max-w-[38ch] text-sm leading-relaxed text-muted">{r.body}</p>
        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => pickUp(resume)}
            disabled={busy}
            className="inline-flex h-11 items-center justify-center rounded-full bg-accent px-5 text-sm font-medium text-accent-fg transition hover:bg-black active:scale-[0.98] disabled:opacity-60"
          >
            {r.pickUp}
          </button>
          <button
            type="button"
            onClick={() => void startFresh()}
            disabled={busy}
            className="inline-flex h-11 items-center justify-center rounded-full border border-line/60 bg-card px-5 text-sm font-medium text-ink transition hover:bg-card-3 active:scale-[0.98] disabled:opacity-60"
          >
            {r.fresh}
          </button>
        </div>
        <p className="mt-4 text-xs leading-relaxed text-muted">{r.warning}</p>
      </div>
    );
  }

  const isCta = variant === "cta";

  return (
    <div id={id} className="scroll-mt-28">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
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
        onDrop={onDrop}
        disabled={busy}
        aria-describedby={error ? `${id ?? variant}-error` : undefined}
        className={`group relative flex w-full flex-col items-center justify-center rounded-[22px] border bg-card text-center outline-none transition duration-300 focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-bg ${
          dragging
            ? "scale-[1.01] border-ink border-dashed shadow-[0_24px_60px_-28px_rgba(25,26,30,0.5)]"
            : "border-line/40 shadow-[0_1px_2px_rgba(25,26,30,0.05),0_18px_40px_-24px_rgba(25,26,30,0.35)] hover:-translate-y-0.5 hover:shadow-[0_1px_2px_rgba(25,26,30,0.05),0_26px_50px_-24px_rgba(25,26,30,0.4)]"
        } ${isCta ? "px-6 py-14 sm:py-20" : "px-6 py-9 sm:py-11"}`}
      >
        {isCta ? (
          <span className="text-sm font-semibold uppercase tracking-[0.16em] text-ink rtl:tracking-normal">
            {busy ? t.opening : t.title}
          </span>
        ) : (
          <span className="text-lg font-semibold tracking-tight text-ink">{busy ? t.opening : dragging ? t.letGo : t.title}</span>
        )}
        <span className="mt-1.5 text-sm text-muted">{t.formats}</span>
        <span className="mt-6 inline-flex items-center justify-center rounded-full bg-accent px-5 py-2.5 text-sm font-medium text-accent-fg transition group-hover:bg-black group-active:scale-[0.98]">
          {busy ? <span className="mk-spin size-4 rounded-full border-2 border-white/30 border-t-white" aria-hidden /> : t.choose}
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_AUDIO}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          void accept(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {error && (
        <p id={`${id ?? variant}-error`} role="alert" className="mt-3 text-center text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
