"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { localStore } from "@/lib/studio/local-store";
import { api } from "@/lib/studio/repo";
import { useMessages } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { useFormat, type MediaClip, type MediaFont, type MediaLibrary, type MediaSong } from "@/components/studio/library";
import { ShellIcon } from "./icons";

type Tab = "songs" | "clips" | "fonts";

export function MediaBrowser({ initial }: { initial: MediaLibrary | null }) {
  const m = useMessages("app");
  const f = useFormat();
  const [lib, setLib] = useState(initial);
  const [localSongs, setLocalSongs] = useState<MediaSong[]>([]);
  const [localClips, setLocalClips] = useState<MediaClip[]>([]);
  const [tab, setTab] = useState<Tab>("songs");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([localStore.listSongs(), localStore.listClips()])
      .then(([songs, clips]) => {
        if (!alive) return;
        setLocalSongs(
          songs.map((s) => ({
            id: s.id,
            title: s.title,
            durationSec: s.durationSec,
            sizeBytes: s.file.size,
            createdAt: new Date(s.createdAt).toISOString(),
            local: true,
          })),
        );
        setLocalClips(
          clips.map((c) => ({
            id: c.id,
            name: c.name,
            durationSec: c.durationSec,
            sizeBytes: c.blob.size,
            createdAt: new Date(c.createdAt).toISOString(),
            thumbnailUrl: null,
            local: true,
          })),
        );
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const refresh = async () => {
    try {
      setLib(await api<MediaLibrary>("/api/library/media"));
    } catch {}
  };

  const remove = async (kind: Tab, item: { id: string; name: string; local?: boolean }) => {
    const msg = kind === "songs" ? m.media.confirmDeleteSong : m.media.confirmDelete;
    if (!confirm(fmt(msg, { name: item.name || m.common.untitled }))) return;
    setError(null);
    try {
      if (item.local && kind === "songs") {
        await localStore.deleteSong(item.id);
        setLocalSongs((l) => l.filter((x) => x.id !== item.id));
        return;
      }
      if (item.local && kind === "clips") {
        await localStore.deleteClip(item.id);
        setLocalClips((l) => l.filter((x) => x.id !== item.id));
        return;
      }
      await api(`/api/${kind}/${encodeURIComponent(item.id)}`, { method: "DELETE" });
      await refresh();
    } catch {
      setError(m.media.deleteFailed);
    }
  };

  const songs = [...(lib?.songs ?? []), ...localSongs];
  const clips = [...(lib?.clips ?? []), ...localClips];
  const fonts = lib?.fonts ?? [];
  const counts: Record<Tab, number> = { songs: songs.length, clips: clips.length, fonts: fonts.length };

  return (
    <div className="space-y-6">
      {lib ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Meter
            label={m.media.storage}
            value={fmt(m.media.storageOf, { used: f.bytes(lib.storage.usedBytes), limit: f.bytes(lib.storage.limitBytes) })}
            ratio={lib.storage.usedBytes / Math.max(1, lib.storage.limitBytes)}
          />
          <Meter
            label={m.media.songsStored}
            value={`${lib.songsStored.used} / ${lib.songsStored.limit}`}
            ratio={lib.songsStored.used / Math.max(1, lib.songsStored.limit)}
          />
        </div>
      ) : (
        <p className="rounded-[20px] border border-line/50 bg-card p-5 text-sm text-muted">{m.media.loadFailed}</p>
      )}

      <div role="tablist" aria-label={m.media.title} className="inline-flex rounded-full border border-line/50 bg-card p-1 shadow-sm">
        {(["songs", "clips", "fonts"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition ${
              tab === t ? "bg-ink text-white" : "text-muted hover:text-ink"
            }`}
          >
            {m.media.tabs[t]}
            <span className={`tabular-nums ${tab === t ? "text-white/60" : "text-placeholder"}`}>{counts[t]}</span>
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div role="tabpanel" className="overflow-hidden rounded-[24px] border border-line/50 bg-card">
        {tab === "songs" &&
          (songs.length ? (
            <Rows>
              {songs.map((s) => (
                <Row
                  key={(s.local ? "l" : "s") + s.id}
                  icon="music"
                  name={s.title || m.common.untitled}
                  local={s.local}
                  meta={[f.duration(s.durationSec), f.bytes(s.sizeBytes), f.date(s.createdAt)]}
                  onDelete={() => remove("songs", { id: s.id, name: s.title, local: s.local })}
                />
              ))}
            </Rows>
          ) : (
            <Empty text={m.media.empty.songs} />
          ))}
        {tab === "clips" &&
          (clips.length ? (
            <Rows>
              {clips.map((c) => (
                <Row
                  key={(c.local ? "l" : "s") + c.id}
                  icon="film"
                  thumb={c.thumbnailUrl}
                  name={c.name || m.common.untitled}
                  local={c.local}
                  meta={[f.duration(c.durationSec), f.bytes(c.sizeBytes), f.date(c.createdAt)]}
                  onDelete={() => remove("clips", { id: c.id, name: c.name, local: c.local })}
                />
              ))}
            </Rows>
          ) : (
            <Empty text={m.media.empty.clips} />
          ))}
        {tab === "fonts" && (
          <>
            {fonts.length ? (
              <Rows>
                {fonts.map((font: MediaFont) => (
                  <Row
                    key={font.id}
                    icon="fonts"
                    name={font.name}
                    meta={[m.media.fontKinds[font.kind], f.date(font.createdAt)]}
                    onDelete={() => remove("fonts", { id: font.id, name: font.name })}
                  />
                ))}
              </Rows>
            ) : (
              <Empty text={m.media.empty.fonts} />
            )}
            <div className="border-t border-line/25 px-5 py-3.5">
              <Link href="/fonts" className="inline-flex items-center gap-1 text-sm font-medium text-ink hover:underline">
                {m.media.manageFonts}
                <ShellIcon name="chevron" className="h-3.5 w-3.5 rtl:-scale-x-100" />
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Meter({ label, value, ratio }: { label: string; value: string; ratio: number }) {
  const pct = Math.min(100, Math.round(ratio * 100));
  return (
    <div className="rounded-[20px] border border-line/50 bg-card p-5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-ink tabular-nums">{value}</p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-card-2">
        <div className={`h-full rounded-full ${pct >= 100 ? "bg-red-500" : pct >= 80 ? "bg-amber-500" : "bg-ink"}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function Rows({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-line/20">{children}</ul>;
}

function Row({
  icon,
  thumb,
  name,
  meta,
  local,
  onDelete,
}: {
  icon: "music" | "film" | "fonts";
  thumb?: string | null;
  name: string;
  meta: string[];
  local?: boolean;
  onDelete: () => void;
}) {
  const m = useMessages("app");
  return (
    <li className="flex items-center gap-3 px-4 py-3 sm:px-5">
      <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-card-2 text-ink">
        {thumb ? (
          // eslint-disable-next-line @next/next/no-img-element -- user uploads from Blob/local storage
          <img src={thumb} alt="" className="h-full w-full object-cover" />
        ) : (
          <ShellIcon name={icon} className="h-4 w-4" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2">
          <span className="truncate text-sm font-medium text-ink">{name}</span>
          {local && (
            <span className="shrink-0 rounded-full bg-card-2 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
              {m.common.thisDevice}
            </span>
          )}
        </p>
        <p className="mt-0.5 truncate text-xs text-muted tabular-nums">{meta.join(" · ")}</p>
      </div>
      <button
        type="button"
        onClick={onDelete}
        aria-label={`${m.common.delete}: ${name}`}
        title={m.common.delete}
        className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-red-50 hover:text-red-600"
      >
        <ShellIcon name="trash" className="h-4 w-4" />
      </button>
    </li>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="px-6 py-14 text-center text-sm text-muted">{text}</p>;
}
