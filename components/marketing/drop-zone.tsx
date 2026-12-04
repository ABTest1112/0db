"use client";

import { useRef, useState, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { ACCEPTED_AUDIO, savePendingSong } from "@/lib/studio/pending-upload";

const AUDIO_EXT = /\.(mp3|wav|flac|m4a)$/i;

function isAudio(file: File) {
  return file.type.startsWith("audio/") || AUDIO_EXT.test(file.name);
}

export function DropZone({ variant = "hero", id }: { variant?: "hero" | "cta"; id?: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept(file: File | undefined) {
    if (!file || busy) return;
    if (!isAudio(file)) {
      setError("That doesn’t look like audio. Use an MP3, WAV, FLAC or M4A file.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await savePendingSong(file);
      router.push("/studio/new");
    } catch {
      setBusy(false);
      setError("Couldn’t read that file in this browser. Try another one.");
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    void accept(e.dataTransfer.files?.[0]);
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
          <span className="text-sm font-semibold uppercase tracking-[0.16em] text-ink">
            {busy ? "Opening the studio…" : "Drop your song to start"}
          </span>
        ) : (
          <span className="text-lg font-semibold tracking-tight text-ink">
            {busy ? "Opening the studio…" : dragging ? "Let go to start" : "Drop your song to start"}
          </span>
        )}
        <span className="mt-1.5 text-sm text-muted">MP3, WAV, FLAC or M4A · no account needed</span>
        <span className="mt-6 inline-flex items-center justify-center rounded-full bg-accent px-5 py-2.5 text-sm font-medium text-accent-fg transition group-hover:bg-black group-active:scale-[0.98]">
          {busy ? (
            <span className="mk-spin size-4 rounded-full border-2 border-white/30 border-t-white" aria-hidden />
          ) : (
            "Choose a file"
          )}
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
