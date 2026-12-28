"use client";

import { useEffect, useId, useRef, useState } from "react";
import { fmt } from "@/lib/i18n/config";
import { useMessages } from "@/lib/i18n/client";
import { MY_CLIPS } from "@/lib/studio/clips/collections";
import { OWN_SET_PREFIX } from "@/lib/studio/packs";
import { ACCEPTED_VIDEO, addOwnClip, isVideoFile, probeVideo, type VideoMeta } from "@/lib/studio/packs/client";
import { getClientEnv } from "@/lib/studio/repo";
import { cx, Modal } from "../ui";

type Picked = { key: string; file: File; meta: VideoMeta };

const pill =
  "inline-flex h-10 select-none items-center justify-center gap-2 rounded-full px-5 text-xs font-semibold uppercase tracking-[0.1em] transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50";

// "Make your own scenepack": upload clips under a name; the set then shows up as a pickable pack.
export function MakePackDialog({
  open,
  onClose,
  remote,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  remote: boolean;
  onCreated: (setId: string) => void;
}) {
  const m = useMessages("setup");
  const t = m.makePack;
  const nameId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<Picked[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  const addFiles = async (files: File[]) => {
    setError(null);
    for (const file of files) {
      if (!isVideoFile(file)) {
        setError(fmt(m.own.notVideo, { name: file.name }));
        continue;
      }
      const meta = await probeVideo(file);
      if (!meta) {
        setError(fmt(m.own.cantPlay, { name: file.name }));
        continue;
      }
      setPicked((cur) => [...cur, { key: `${file.name}:${file.size}:${file.lastModified}:${cur.length}`, file, meta }]);
    }
  };

  const create = async () => {
    const clean = name.trim().slice(0, 80);
    if (!clean || !picked.length || busy) return;
    if (clean.toLowerCase() === MY_CLIPS.toLowerCase()) {
      setError(t.reserved);
      return;
    }
    setError(null);
    try {
      const env = remote ? await getClientEnv() : null;
      const userId = env?.canSave ? (env.user?.id ?? null) : null;
      for (let i = 0; i < picked.length; i++) {
        const p = picked[i];
        setBusy(fmt(t.adding, { n: i + 1, total: picked.length }));
        await addOwnClip(p.file, p.meta, {
          remote: !!userId,
          userId,
          collection: clean,
          onProgress: (pct) => setBusy(fmt(t.uploading, { n: i + 1, total: picked.length, pct: Math.round(pct) })),
        });
      }
      setBusy(null);
      setName("");
      setPicked([]);
      onCreated(`${OWN_SET_PREFIX}${clean}`);
    } catch (err) {
      setBusy(null);
      setError(err instanceof Error && err.message ? err.message : t.failed);
    }
  };

  return (
    <Modal open={open} onClose={busy ? undefined : onClose} title={t.title} className="max-w-lg">
      <p className="-mt-1 text-sm leading-relaxed text-muted">{t.body}</p>
      <form
        className="mt-5"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <label htmlFor={nameId} className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
          {t.nameLabel}
        </label>
        <input
          id={nameId}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t.namePlaceholder}
          maxLength={80}
          autoFocus
          className="mt-1.5 h-10 w-full rounded-full border border-line/60 bg-card px-4 text-sm outline-none placeholder:text-placeholder focus:border-line-strong"
        />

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
            "mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed px-4 py-6 text-center transition",
            dragging ? "border-ink bg-card-3" : "border-line/80 bg-card-2/60",
          )}
        >
          <p className="text-sm font-medium text-ink">{m.own.drop}</p>
          <p className="mt-0.5 text-xs text-muted">{m.own.formats}</p>
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={!!busy}
            className={cx(pill, "mt-3 h-9 border border-line/60 bg-card text-ink hover:bg-card-3")}
          >
            {picked.length ? m.own.addMore : m.own.choose}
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

        {picked.length > 0 && (
          <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto">
            {picked.map((p) => (
              <li key={p.key} className="flex items-center justify-between gap-2 rounded-xl bg-card-2 py-1.5 pe-1.5 ps-3 text-sm">
                <span className="truncate text-ink-2">{p.file.name}</span>
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => setPicked((cur) => cur.filter((x) => x.key !== p.key))}
                  aria-label={m.own.remove}
                  title={m.own.remove}
                  className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-black/5 hover:text-ink disabled:opacity-40"
                >
                  <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                    <path d="M7 7l10 10M17 7L7 17" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        )}

        <p className="mt-3 text-xs text-muted">{remote ? m.own.accountNote : m.own.localNote}</p>
        {busy && (
          <p role="status" className="mt-2 text-xs text-ink-2">
            {busy}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </p>
        )}

        <div className="mt-6 flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} disabled={!!busy} className={cx(pill, "border border-line/60 bg-card text-ink hover:bg-card-3")}>
            {t.cancel}
          </button>
          <button
            type="submit"
            disabled={!name.trim() || !picked.length || !!busy}
            className={cx(pill, "bg-ink text-white hover:bg-black disabled:bg-disabled")}
          >
            {busy ? <span className="size-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden /> : null}
            {t.create}
          </button>
        </div>
        {!busy && (!name.trim() || !picked.length) && (
          <p className="mt-2 text-end text-[11px] text-muted">{!name.trim() ? t.needName : t.needClips}</p>
        )}
      </form>
    </Modal>
  );
}
