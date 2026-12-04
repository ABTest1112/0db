"use client";

import { useEffect, useRef, useState } from "react";
import type { ClipSource } from "@/lib/studio/types";
import type { StudioEnv } from "@/lib/studio/env";
import { PROCEDURAL_COLLECTIONS } from "@/lib/studio/clips/procedural";
import { MY_CLIPS, proceduralClips, STOCK_PRESETS } from "@/lib/studio/clips/collections";
import { localStore } from "@/lib/studio/local-store";
import { resolveClipUrl } from "@/lib/studio/clip-urls";
import { api, ApiError, uploadToBlob } from "@/lib/studio/repo";
import { randomId } from "@/lib/studio/prng";
import { ProceduralThumb } from "../previews";
import { Button, Card, Chip, cx, Eyebrow, Icon, Notice, Segmented, Spinner } from "../ui";

export type ClipSelection = { collection: string; label: string; clips: ClipSource[]; selected: string[] };

export function defaultClipSelection(): ClipSelection {
  const c = PROCEDURAL_COLLECTIONS[0];
  return { collection: `proc:${c.id}`, label: c.name, clips: proceduralClips(c.id), selected: [] };
}

export function selectedClips(sel: ClipSelection): ClipSource[] {
  return sel.selected.length ? sel.clips.filter((c) => sel.selected.includes(c.id)) : sel.clips;
}

type Tab = "builtin" | "stock" | "mine";

export function ClipsStep({ env, value, onChange }: { env: StudioEnv; value: ClipSelection; onChange: (s: ClipSelection) => void }) {
  const [tab, setTab] = useState<Tab>(value.collection.startsWith("stock:") ? "stock" : value.collection.startsWith("mine:") ? "mine" : "builtin");
  const count = selectedClips(value).length;
  return (
    <div className="space-y-5">
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Eyebrow>Clips</Eyebrow>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-ink">Point the batch at a collection</h2>
            <p className="mt-1 text-sm text-muted">
              Using <span className="font-medium text-ink">{value.label}</span> · {count} clip{count === 1 ? "" : "s"}. Every video gets its own
              order and offsets.
            </p>
          </div>
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { id: "builtin", label: "Built-in" },
              { id: "stock", label: "Stock" },
              { id: "mine", label: "My clips" },
            ]}
          />
        </div>
      </Card>
      {tab === "builtin" && <BuiltinTab value={value} onChange={onChange} />}
      {tab === "stock" && <StockTab env={env} value={value} onChange={onChange} />}
      {tab === "mine" && <MineTab env={env} value={value} onChange={onChange} />}
    </div>
  );
}

function BuiltinTab({ value, onChange }: { value: ClipSelection; onChange: (s: ClipSelection) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {PROCEDURAL_COLLECTIONS.map((c) => {
        const active = value.collection === `proc:${c.id}`;
        return (
          <button
            key={c.id}
            type="button"
            onClick={() => onChange({ collection: `proc:${c.id}`, label: c.name, clips: proceduralClips(c.id), selected: [] })}
            className={cx(
              "group overflow-hidden rounded-[20px] border bg-card text-left transition",
              active ? "border-ink ring-2 ring-ink" : "border-line/40 hover:border-line-strong",
            )}
          >
            <div className="aspect-[4/5] overflow-hidden bg-black">
              <ProceduralThumb clipId={`proc:${c.id}:${(c.name.length * 3) % 8}`} />
            </div>
            <div className="p-3">
              <p className="text-sm font-semibold text-ink">{c.name}</p>
              <p className="text-xs text-muted">{c.blurb}</p>
            </div>
          </button>
        );
      })}
      <p className="col-span-full text-xs text-muted">Built-in collections are generated in your browser — no downloads, no keys.</p>
    </div>
  );
}

function StockTab({ env, value, onChange }: { env: StudioEnv; value: ClipSelection; onChange: (s: ClipSelection) => void }) {
  const [query, setQuery] = useState(value.collection.startsWith("stock:") ? value.collection.slice(6) : "");
  const [state, setState] = useState<{ loading: boolean; error?: string; unavailable?: boolean }>({ loading: false });
  const enabled = env.features.stockClips && !state.unavailable;

  const search = async (q: string, label?: string) => {
    const term = q.trim();
    if (!term) return;
    setQuery(term);
    setState({ loading: true });
    try {
      const d = await api<{ clips: ClipSource[] }>(`/api/stock?query=${encodeURIComponent(term)}`);
      if (!d.clips.length) {
        setState({ loading: false, error: "No portrait clips found for that. Try another word." });
        return;
      }
      onChange({ collection: `stock:${term}`, label: label ?? term, clips: d.clips, selected: [] });
      setState({ loading: false });
    } catch (err) {
      if (err instanceof ApiError && err.notConfigured) setState({ loading: false, unavailable: true });
      else setState({ loading: false, error: err instanceof Error ? err.message : "Search failed." });
    }
  };

  if (!enabled) {
    return (
      <Card className="p-6 opacity-80">
        <p className="text-sm font-medium text-ink">Stock clips aren&apos;t set up on this server.</p>
        <p className="mt-1 text-sm text-muted">
          Add a free <span className="font-mono text-xs">PEXELS_API_KEY</span> to browse portrait stock footage. Built-in collections and your
          own clips work without it.
        </p>
      </Card>
    );
  }

  const isStock = value.collection.startsWith("stock:");
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap gap-2">
        {STOCK_PRESETS.map((p) => (
          <Chip key={p.id} active={value.collection === `stock:${p.id}`} onClick={() => search(p.id, p.name)}>
            {p.name}
          </Chip>
        ))}
      </div>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void search(query);
        }}
      >
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search footage, e.g. rain window"
          className="h-10 min-w-0 flex-1 rounded-full border border-line/40 bg-card-3 px-4 text-sm outline-none focus:border-line"
        />
        <Button type="submit" variant="primary" disabled={state.loading}>
          {state.loading ? <Spinner /> : "Search"}
        </Button>
      </form>
      {state.error && (
        <Notice tone="warn" className="mt-4">
          {state.error}
        </Notice>
      )}
      {isStock && (
        <>
          <p className="mt-5 text-xs text-muted">Tap clips to leave them out. Videos provided by Pexels.</p>
          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {value.clips.map((c) => {
              const on = !value.selected.length || value.selected.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    const cur = value.selected.length ? value.selected : value.clips.map((x) => x.id);
                    const next = on ? cur.filter((id) => id !== c.id) : [...cur, c.id];
                    if (next.length) onChange({ ...value, selected: next.length === value.clips.length ? [] : next });
                  }}
                  className={cx("relative aspect-[9/16] overflow-hidden rounded-xl bg-card-2 transition", !on && "opacity-30")}
                >
                  {c.thumbnailUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.thumbnailUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
                  )}
                  {on && (
                    <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-ink">
                      <Icon name="check" className="h-3 w-3" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
    </Card>
  );
}

async function probeVideo(file: File): Promise<{ duration: number; width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.src = url;
    await new Promise<void>((resolve, reject) => {
      v.onloadedmetadata = () => resolve();
      v.onerror = () => reject(new Error(`${file.name} isn't a video this browser can play.`));
    });
    return { duration: v.duration || 0, width: v.videoWidth, height: v.videoHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

type ServerClip = { id: string; url: string; durationSec: number; width: number | null; height: number | null; collection: string };

function MineTab({ env, value, onChange }: { env: StudioEnv; value: ClipSelection; onChange: (s: ClipSelection) => void }) {
  const remote = env.canSave;
  const [clips, setClips] = useState<ClipSource[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    const load = remote
      ? api<{ clips: ServerClip[] }>(`/api/clips`).then((d) =>
          d.clips.map(
            (c): ClipSource => ({
              id: `clip:${c.id}`,
              url: c.url,
              durationSec: c.durationSec,
              width: c.width ?? undefined,
              height: c.height ?? undefined,
              kind: "upload",
              name: c.collection,
            }),
          ),
        )
      : localStore.listClips().then((list) =>
          list.map(
            (c): ClipSource => ({
              id: `local:${c.id}`,
              url: "",
              durationSec: c.durationSec,
              width: c.width,
              height: c.height,
              kind: "local",
              name: c.name,
            }),
          ),
        );
    load
      .then((list) => alive && setClips(list))
      .catch((err) => {
        if (!alive) return;
        setClips([]);
        setError(err instanceof Error ? err.message : "Couldn't load your clips.");
      });
    return () => {
      alive = false;
    };
  }, [remote]);

  const applyClips = (list: ClipSource[]) => {
    if (list.length) onChange({ collection: `mine:${MY_CLIPS}`, label: MY_CLIPS, clips: list, selected: [] });
  };

  const addFiles = async (files: FileList) => {
    setError(null);
    const added: ClipSource[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("video/")) {
        setError(`${file.name} isn't a video file.`);
        continue;
      }
      try {
        setBusy(`Adding ${file.name}…`);
        const meta = await probeVideo(file);
        if (remote) {
          const blob = await uploadToBlob("clips", env.user!.id, file, file.name, (p) => setBusy(`Uploading ${file.name} · ${Math.round(p)}%`));
          const d = await api<{ clip: ServerClip }>("/api/clips", {
            method: "POST",
            json: {
              collection: MY_CLIPS,
              url: blob.url,
              durationSec: meta.duration,
              width: meta.width,
              height: meta.height,
              sizeBytes: file.size,
            },
          });
          added.push({ id: `clip:${d.clip.id}`, url: blob.url, durationSec: meta.duration, width: meta.width, height: meta.height, kind: "upload", name: file.name });
        } else {
          const id = randomId();
          await localStore.putClip({ id, collection: MY_CLIPS, name: file.name, blob: file, durationSec: meta.duration, width: meta.width, height: meta.height, createdAt: Date.now() });
          added.push({ id: `local:${id}`, url: "", durationSec: meta.duration, width: meta.width, height: meta.height, kind: "local", name: file.name });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : `Couldn't add ${file.name}.`);
      }
    }
    setBusy(null);
    const next = [...added, ...(clips ?? [])];
    setClips(next);
    applyClips(next);
  };

  const remove = async (c: ClipSource) => {
    try {
      if (c.id.startsWith("clip:")) await api(`/api/clips/${c.id.slice(5)}`, { method: "DELETE" });
      else await localStore.deleteClip(c.id.slice(6));
      const next = (clips ?? []).filter((x) => x.id !== c.id);
      setClips(next);
      if (value.collection.startsWith("mine:")) {
        if (next.length) applyClips(next);
        else onChange(defaultClipSelection());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't delete that clip.");
    }
  };

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {remote
            ? "Uploaded to your account, reusable in every batch."
            : env.user
              ? "Kept on this device (file storage isn't configured)."
              : "Kept on this device. Sign in to keep them across devices."}
        </p>
        <div className="flex gap-2">
          {!!clips?.length && !value.collection.startsWith("mine:") && <Button onClick={() => applyClips(clips)}>Use my clips</Button>}
          <Button variant="primary" onClick={() => input.current?.click()} disabled={!!busy}>
            {busy ? <Spinner /> : <Icon name="upload" />} Add videos
          </Button>
        </div>
        <input
          ref={input}
          type="file"
          accept="video/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      {busy && <p className="mt-3 text-xs text-muted">{busy}</p>}
      {error && (
        <Notice tone="error" className="mt-4">
          {error}
        </Notice>
      )}
      {clips === null ? (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      ) : clips.length ? (
        <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {clips.map((c) => (
            <div key={c.id} className="group relative aspect-[9/16] overflow-hidden rounded-xl bg-card-2">
              <ClipVideoThumb clip={c} />
              <button
                type="button"
                onClick={() => remove(c)}
                aria-label="Delete clip"
                className="absolute right-1.5 top-1.5 hidden h-6 w-6 items-center justify-center rounded-full bg-white/90 text-ink shadow group-hover:flex"
              >
                <Icon name="trash" className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="py-10 text-center text-sm text-muted">No clips yet. Add a few vertical videos of your own.</p>
      )}
    </Card>
  );
}

function ClipVideoThumb({ clip }: { clip: ClipSource }) {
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
      crossOrigin={src.startsWith("blob:") ? undefined : "anonymous"}
      className="h-full w-full object-cover"
      onMouseEnter={(e) => void e.currentTarget.play().catch(() => {})}
      onMouseLeave={(e) => e.currentTarget.pause()}
    />
  );
}
