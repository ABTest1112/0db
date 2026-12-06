"use client";
// /fonts: saved caption styles ("My fonts"), uploaded font files and the 31 built-in styles.
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { CaptionStyleDef } from "@/lib/studio/types";
import { CAPTION_PRESET_IDS } from "@/lib/studio/types";
import type { StudioEnv } from "@/lib/studio/env";
import { useMessages } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { CAPTION_PRESETS, DEFAULT_STYLE } from "@/lib/studio/captions/presets";
import { deleteMyFont, FontError, fontFaceId, listMyFonts, saveMyFont, updateMyFont, uploadFontFile, type MyFont } from "@/lib/studio/fonts/client";
import { PresetTile, StyleCanvas } from "../captions/preset-tile";
import { StyleBuilder } from "../captions/style-builder";
import { Icon, Notice, Spinner, cx } from "../ui";

type Editing = { key: number; initial: CaptionStyleDef; fontId?: string; name: string };

const pill = "inline-flex h-9 items-center justify-center gap-2 rounded-full px-4 text-[11px] font-semibold uppercase tracking-[0.12em] transition disabled:opacity-45";
const smallBtn = "rounded-full px-2.5 py-1 text-[12px] font-medium text-ink-2 transition hover:bg-black/5 hover:text-ink disabled:opacity-40";

function SectionHead({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{title}</h2>
        {sub && <p className="mt-1 max-w-xl text-sm text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function FontsManager({ env }: { env: StudioEnv }) {
  const m = useMessages("fonts");
  const p = m.page;
  const [fonts, setFonts] = useState<MyFont[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const builderRef = useRef<HTMLDivElement>(null);
  const keyRef = useRef(0);

  useEffect(() => {
    let alive = true;
    listMyFonts()
      .then((list) => alive && setFonts(list))
      .catch(() => {
        if (!alive) return;
        setFonts([]);
        setError(p.loadError);
      });
    return () => {
      alive = false;
    };
  }, [p.loadError]);

  useEffect(() => {
    if (editing) builderRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [editing]);

  const refresh = async () => {
    try {
      setFonts(await listMyFonts());
    } catch {
      setError(p.loadError);
    }
  };

  const run = async (id: string, fn: () => Promise<unknown>) => {
    setBusy(id);
    setError(null);
    try {
      await fn();
      await refresh();
    } catch {
      setError(p.actionError);
    }
    setBusy(null);
  };

  const open = (initial: CaptionStyleDef, name: string, fontId?: string) => setEditing({ key: ++keyRef.current, initial, name, fontId });

  const upload = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      await uploadFontFile(file);
      await refresh();
    } catch (e) {
      setError(e instanceof FontError ? m.errors[e.code] : m.errors.upload);
    }
    setUploading(false);
  };

  const styles = fonts?.filter((f) => f.style) ?? [];
  const files = fonts?.filter((f) => f.fileUrl && !f.style) ?? [];

  const nameRow = (f: MyFont) =>
    renaming?.id === f.id ? (
      <form
        className="flex min-w-0 flex-1 items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          const name = renaming.name.trim();
          setRenaming(null);
          if (name && name !== f.name) void run(f.id, () => updateMyFont(f.id, { name }));
        }}
      >
        <input
          autoFocus
          aria-label={p.nameLabel}
          maxLength={80}
          value={renaming.name}
          onChange={(e) => setRenaming({ id: f.id, name: e.target.value })}
          onKeyDown={(e) => e.key === "Escape" && setRenaming(null)}
          className="h-8 min-w-0 flex-1 rounded-full border border-line/60 bg-card-2 px-3 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink"
        />
        <button type="submit" className={cx(smallBtn, "bg-ink text-white hover:bg-black hover:text-white")}>
          {p.save}
        </button>
      </form>
    ) : (
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-ink">{f.name}</p>
        {f.local && <p className="text-[12px] text-muted">{p.inBrowser}</p>}
      </div>
    );

  const remove = (f: MyFont, file: boolean) => {
    if (!window.confirm(fmt(file ? p.confirmDeleteFile : p.confirmDelete, { name: f.name }))) return;
    void run(f.id, () => deleteMyFont(f.id));
  };

  return (
    <div>
      {!env.user && <Notice className="mb-6">{p.localNote}</Notice>}
      {error && (
        <Notice tone="error" className="mb-6">
          {error}
        </Notice>
      )}

      {editing && (
        <div ref={builderRef} className="mb-12 scroll-mt-6">
          <StyleBuilder
            key={editing.key}
            mode="library"
            initial={editing.initial}
            initialName={editing.name}
            onUse={() => undefined}
            onCancel={() => setEditing(null)}
            onSave={async (style, name) => {
              if (editing.fontId) await updateMyFont(editing.fontId, { name, style });
              else await saveMyFont(name, style);
              setEditing(null);
              await refresh();
            }}
          />
        </div>
      )}

      <section className="mb-12">
        <SectionHead
          title={p.myFonts}
          action={
            <button type="button" onClick={() => open(DEFAULT_STYLE, "")} className={cx(pill, "bg-ink text-white hover:bg-black")}>
              <Icon name="plus" className="h-3.5 w-3.5" />
              {p.newFont}
            </button>
          }
        />
        {fonts === null ? (
          <div className="flex justify-center py-12">
            <Spinner className="h-5 w-5 text-muted" />
          </div>
        ) : styles.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {styles.map((f) => (
              <div key={f.id} className="overflow-hidden rounded-[20px] border border-line/50 bg-card">
                <div className="h-32 bg-black">
                  <StyleCanvas style={f.style!} text={f.name} />
                </div>
                <div className="flex items-center gap-2 px-4 pb-1 pt-3">
                  {nameRow(f)}
                  {busy === f.id && <Spinner className="h-3.5 w-3.5 text-muted" />}
                </div>
                <div className="flex flex-wrap gap-0.5 px-2.5 pb-3">
                  <button type="button" className={smallBtn} onClick={() => open(f.style!, f.name, f.id)}>
                    {p.edit}
                  </button>
                  <button type="button" className={smallBtn} onClick={() => setRenaming({ id: f.id, name: f.name })}>
                    {p.rename}
                  </button>
                  <button type="button" className={smallBtn} disabled={busy === f.id} onClick={() => void run(f.id, () => saveMyFont(fmt(p.copyName, { name: f.name }), f.style!))}>
                    {p.duplicate}
                  </button>
                  <button type="button" className={cx(smallBtn, "ms-auto text-red-600 hover:bg-red-50 hover:text-red-700")} disabled={busy === f.id} onClick={() => remove(f, false)}>
                    {p.delete}
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-[20px] border border-dashed border-line-strong/60 bg-card/60 px-6 py-10 text-center text-sm text-muted">{p.myFontsEmpty}</div>
        )}
      </section>

      <section className="mb-12">
        <SectionHead
          title={p.uploaded}
          sub={p.uploadedSub}
          action={
            <>
              <button type="button" disabled={uploading} onClick={() => fileInput.current?.click()} className={cx(pill, "border border-line/60 bg-card text-ink hover:bg-card-3")}>
                {uploading ? <Spinner className="h-3 w-3" /> : <Icon name="upload" className="h-3.5 w-3.5" />}
                {uploading ? p.uploading : p.upload}
              </button>
              <input
                ref={fileInput}
                type="file"
                accept=".ttf,.otf,.woff,.woff2"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void upload(f);
                  e.target.value = "";
                }}
              />
            </>
          }
        />
        {fonts !== null &&
          (files.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {files.map((f) => {
                const style: CaptionStyleDef = { ...DEFAULT_STYLE, face: fontFaceId(f), caseMode: "as-is", appear: "line", size: 0.9 };
                return (
                  <div key={f.id} className="overflow-hidden rounded-[20px] border border-line/50 bg-card">
                    <div className="h-24 bg-[#191a1e]">
                      <StyleCanvas style={style} text={p.fileSample} bg="#191a1e" />
                    </div>
                    <div className="flex items-center gap-2 px-4 pb-1 pt-3">
                      {nameRow(f)}
                      {busy === f.id && <Spinner className="h-3.5 w-3.5 text-muted" />}
                    </div>
                    <div className="flex flex-wrap gap-0.5 px-2.5 pb-3">
                      <button type="button" className={smallBtn} onClick={() => open(style, f.name)}>
                        {p.makeStyle}
                      </button>
                      <button type="button" className={smallBtn} onClick={() => setRenaming({ id: f.id, name: f.name })}>
                        {p.rename}
                      </button>
                      <button type="button" className={cx(smallBtn, "ms-auto text-red-600 hover:bg-red-50 hover:text-red-700")} disabled={busy === f.id} onClick={() => remove(f, true)}>
                        {p.delete}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-[20px] border border-dashed border-line-strong/60 bg-card/60 px-6 py-8 text-center text-sm text-muted">{p.uploadedEmpty}</div>
          ))}
      </section>

      <section>
        <SectionHead title={p.builtIn} sub={p.builtInSub} />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {CAPTION_PRESET_IDS.map((id) => {
            const preset = CAPTION_PRESETS[id];
            return (
              <div key={id} className="space-y-2">
                <PresetTile choice={{ preset: id }} />
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="truncate text-[13px] font-medium text-ink" dir="auto">
                    {preset.label}
                  </span>
                  <button type="button" onClick={() => open(preset.style, fmt(p.copyName, { name: preset.label }))} className={cx(smallBtn, "shrink-0")}>
                    {p.startFrom}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
