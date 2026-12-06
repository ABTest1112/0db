"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { VideoSpec } from "@/lib/studio/types";
import { localStore } from "@/lib/studio/local-store";
import { api, deleteBatch, isLocalId } from "@/lib/studio/repo";
import { useLocale, useMessages } from "@/lib/i18n/client";
import { fmt, type Locale } from "@/lib/i18n/config";
import { ShellIcon } from "@/components/app-shell/icons";
import { SpecCanvas } from "./previews";

// ---- Shapes shared with lib/studio/server/library.ts and /api/library/* ----

export type ProjectItem = {
  id: string; // uuid, or "local-<id>" for batches kept in this browser
  name: string;
  songTitle: string;
  createdAt: string;
  videoCount: number;
  firstSpec: VideoSpec | null;
  local: boolean;
};

export type MediaSong = { id: string; title: string; durationSec: number; sizeBytes: number; createdAt: string; local: boolean };
export type MediaClip = {
  id: string;
  name: string;
  durationSec: number;
  sizeBytes: number;
  createdAt: string;
  thumbnailUrl: string | null;
  local: boolean;
};
export type MediaFont = { id: string; name: string; kind: "file" | "drawn" | "style"; createdAt: string };
export type MediaLibrary = {
  songs: MediaSong[];
  clips: MediaClip[];
  fonts: MediaFont[];
  storage: { usedBytes: number; limitBytes: number };
  songsStored: { used: number; limit: number };
};

export type ExportItem = {
  id: string;
  videoId: string;
  batchId: string;
  title: string;
  version: number | null;
  spec: VideoSpec | null;
  url: string | null;
  createdAt: string;
  daysLeft: number;
};

// ---- Formatting (UTC so server and client render the same text) ----

const intlLocale = (l: Locale) => (l === "he" ? "he-IL" : "en-US");

export function useFormat() {
  const locale = useLocale();
  const m = useMessages("app").common;
  return useMemo(() => {
    const dateFmt = new Intl.DateTimeFormat(intlLocale(locale), { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
    const num = new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 1 });
    return {
      date: (iso: string) => dateFmt.format(new Date(iso)),
      duration: (sec: number) => {
        const s = Math.max(0, Math.round(sec));
        return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
      },
      bytes: (n: number) => {
        if (n >= 1024 ** 3) return `${num.format(n / 1024 ** 3)} GB`;
        if (n >= 1024 ** 2) return `${num.format(n / 1024 ** 2)} MB`;
        return `${num.format(Math.max(0, n) / 1024)} KB`;
      },
      versions: (n: number) => (n === 1 ? m.versionsOne : fmt(m.versionsMany, { n })),
    };
  }, [locale, m]);
}

// ---- Local (this browser) projects ----

export function useLocalProjects() {
  const [items, setItems] = useState<ProjectItem[] | null>(null);
  useEffect(() => {
    let alive = true;
    Promise.all([localStore.listBatches(), localStore.listSongs()])
      .then(([batches, songs]) => {
        if (!alive) return;
        const titles = new Map(songs.map((s) => [s.id, s.title]));
        setItems(
          batches.map((b) => ({
            id: `local-${b.id}`,
            name: b.name,
            songTitle: titles.get(b.songId) ?? b.settings.songTitle ?? "",
            createdAt: new Date(b.createdAt).toISOString(),
            videoCount: b.videos.length,
            firstSpec: b.videos[0]?.spec ?? null,
            local: true,
          })),
        );
      })
      .catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, []);
  return [items, setItems] as const;
}

// ---- Preview that holds a frame and plays while hovered ----

export function HoverPreview({ spec, active }: { spec: VideoSpec; active: boolean }) {
  const D = Math.max(0.5, spec.segment.end - spec.segment.start);
  const clock = useRef({ base: Math.min(1.2, D * 0.25), started: 0 });

  useEffect(() => {
    const c = clock.current;
    if (active) c.started = performance.now();
    else if (c.started) {
      c.base = (c.base + (performance.now() - c.started) / 1000) % D;
      c.started = 0;
    }
  }, [active, D]);

  const getTime = useCallback(() => {
    const c = clock.current;
    return c.started ? (c.base + (performance.now() - c.started) / 1000) % D : c.base;
  }, [D]);
  const isPlaying = useCallback(() => clock.current.started !== 0, []);

  return <SpecCanvas spec={spec} getTime={getTime} isPlaying={isPlaying} maxWidth={360} fps={active ? 30 : 4} />;
}

// ---- Project card + grid ----

type CardHandlers = { onRename: (p: ProjectItem, name: string) => Promise<void>; onDelete: (p: ProjectItem) => void };

function ProjectCard({ p, onRename, onDelete }: { p: ProjectItem } & CardHandlers) {
  const m = useMessages("app");
  const f = useFormat();
  const [hover, setHover] = useState(false);
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => !menuRef.current?.contains(e.target as Node) && setMenu(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name") ?? "").trim();
    if (!name || name === p.name) return setEditing(false);
    setSaving(true);
    try {
      await onRename(p, name);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const href = `/batch/${p.id}`;
  return (
    <article
      className="group relative overflow-hidden rounded-[22px] border border-line/50 bg-card shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition hover:shadow-[0_14px_32px_-18px_rgba(16,24,40,0.35)]"
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
    >
      <Link href={href} className="block" aria-label={p.name || m.common.untitled} title={m.common.play}>
        <div className="relative aspect-[9/16] overflow-hidden bg-[#111215]">
          {p.firstSpec ? (
            <HoverPreview spec={p.firstSpec} active={hover} />
          ) : (
            <div className="grid h-full place-items-center text-white/40">
              <ShellIcon name="film" className="h-8 w-8" />
            </div>
          )}
          {p.local && (
            <span className="absolute bottom-2 start-2 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-white backdrop-blur">
              {m.common.thisDevice}
            </span>
          )}
        </div>
      </Link>
      <div className="p-3.5">
        {editing ? (
          <form onSubmit={submit} className="flex items-center gap-1.5">
            <input
              name="name"
              defaultValue={p.name}
              autoFocus
              maxLength={120}
              aria-label={m.projects.nameLabel}
              disabled={saving}
              onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
              className="h-8 min-w-0 flex-1 rounded-lg border border-line/60 bg-card-3 px-2 text-sm text-ink outline-none focus:border-ink"
            />
            <button type="submit" disabled={saving} aria-label={m.common.save} className="grid size-8 place-items-center rounded-lg bg-ink text-white">
              <ShellIcon name="check" className="h-4 w-4" />
            </button>
          </form>
        ) : (
          <Link href={href} className="block truncate text-sm font-semibold text-ink hover:underline">
            {p.name || m.common.untitled}
          </Link>
        )}
        {p.songTitle && (
          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted">
            <ShellIcon name="music" className="h-3 w-3 shrink-0" />
            <span className="truncate">{p.songTitle}</span>
          </p>
        )}
        <p className="mt-1 text-xs text-muted">
          {f.date(p.createdAt)} · {f.versions(p.videoCount)}
        </p>
      </div>

      <div ref={menuRef} className="absolute end-2 top-2">
        <button
          type="button"
          aria-label={m.projects.actions}
          aria-haspopup="menu"
          aria-expanded={menu}
          onClick={() => setMenu((v) => !v)}
          className="grid size-8 place-items-center rounded-full bg-white/90 text-ink shadow transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 data-[open=true]:opacity-100"
          data-open={menu}
        >
          <ShellIcon name="more" className="h-4 w-4" />
        </button>
        {menu && (
          <div role="menu" className="absolute end-0 top-full z-20 mt-1.5 w-40 rounded-2xl border border-line/40 bg-card p-1.5 shadow-lg">
            <Link role="menuitem" href={href} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink hover:bg-card-3">
              <ShellIcon name="chevron" className="h-4 w-4 rtl:-scale-x-100" />
              {m.common.open}
            </Link>
            <button
              role="menuitem"
              type="button"
              onClick={() => {
                setMenu(false);
                setEditing(true);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-start text-sm text-ink hover:bg-card-3"
            >
              <ShellIcon name="edit" className="h-4 w-4" />
              {m.common.rename}
            </button>
            <button
              role="menuitem"
              type="button"
              onClick={() => {
                setMenu(false);
                onDelete(p);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-start text-sm text-red-600 hover:bg-red-50"
            >
              <ShellIcon name="trash" className="h-4 w-4" />
              {m.common.delete}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

function NewVideoTile() {
  const m = useMessages("app");
  return (
    <Link
      href="/studio/new"
      className="flex aspect-[9/16] flex-col items-center justify-center gap-3 rounded-[22px] border-2 border-dashed border-line/50 bg-card/50 text-ink transition hover:border-ink/40 hover:bg-card"
    >
      <span className="grid size-12 place-items-center rounded-full bg-ink text-white">
        <ShellIcon name="plus" className="h-5 w-5" />
      </span>
      <span className="text-xs font-semibold uppercase tracking-[0.14em]">{m.common.newVideo}</span>
    </Link>
  );
}

type Sort = "newest" | "oldest" | "name" | "versions";

// Account projects (from the server) merged with the ones kept in this browser.
export function ProjectsBrowser({
  initial,
  variant,
  limit,
  guest = false,
}: {
  initial: ProjectItem[];
  variant: "full" | "recent";
  limit?: number;
  guest?: boolean;
}) {
  const m = useMessages("app");
  const locale = useLocale();
  const [remote, setRemote] = useState(initial);
  const [local, setLocal] = useLocalProjects();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("newest");
  const [error, setError] = useState<string | null>(null);

  const all = useMemo(() => [...remote, ...(local ?? [])], [remote, local]);
  const shown = useMemo(() => {
    const q = query.trim().toLocaleLowerCase(locale);
    const list = q
      ? all.filter((p) => `${p.name} ${p.songTitle}`.toLocaleLowerCase(locale).includes(q))
      : [...all];
    const collator = new Intl.Collator(locale);
    list.sort((a, b) => {
      if (sort === "name") return collator.compare(a.name, b.name);
      if (sort === "versions") return b.videoCount - a.videoCount;
      const d = a.createdAt.localeCompare(b.createdAt);
      return sort === "oldest" ? d : -d;
    });
    return limit ? list.slice(0, limit) : list;
  }, [all, query, sort, limit, locale]);

  const update = (id: string, fn: (p: ProjectItem) => ProjectItem | null) => {
    const apply = (list: ProjectItem[]) => list.flatMap((p) => (p.id === id ? (fn(p) ?? []) : [p]));
    if (isLocalId(id)) setLocal((l) => (l ? apply(l) : l));
    else setRemote(apply);
  };

  const onRename = async (p: ProjectItem, name: string) => {
    setError(null);
    try {
      if (p.local) {
        const b = await localStore.getBatch(p.id.slice(6));
        if (b) await localStore.putBatch({ ...b, name });
      } else {
        await api(`/api/batches/${encodeURIComponent(p.id)}`, { method: "PATCH", json: { name } });
      }
      update(p.id, (x) => ({ ...x, name }));
    } catch {
      setError(m.projects.renameFailed);
    }
  };

  const onDelete = async (p: ProjectItem) => {
    if (!confirm(fmt(m.projects.confirmDelete, { name: p.name || m.common.untitled }))) return;
    setError(null);
    try {
      await deleteBatch(p.id);
      update(p.id, () => null);
    } catch {
      setError(m.projects.deleteFailed);
    }
  };

  const loading = local === null;

  if (variant === "recent") {
    return (
      <section>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-[-0.035em] text-ink sm:text-4xl">{m.dashboard.title}</h1>
            <p className="mt-1.5 text-sm text-muted">{all.length ? m.dashboard.subtitleHas : m.dashboard.subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            {all.length > 0 && (
              <Link
                href="/projects"
                className="inline-flex h-10 items-center rounded-full border border-line/60 bg-card px-4 text-xs font-semibold uppercase tracking-[0.12em] text-ink shadow-sm transition hover:bg-card-3"
              >
                {m.common.allProjects}
              </Link>
            )}
            <NewVideoButton />
          </div>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          <NewVideoTile />
          {shown.map((p) => (
            <ProjectCard key={p.id} p={p} onRename={onRename} onDelete={onDelete} />
          ))}
          {loading && remote.length === 0 && <SkeletonCard />}
        </div>
      </section>
    );
  }

  return (
    <section>
      {guest && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-line/50 bg-card p-4 sm:px-5">
          <p className="flex items-center gap-2.5 text-sm text-ink-2">
            <ShellIcon name="lock" className="h-4 w-4 shrink-0" />
            {m.projects.guestNote}
          </p>
          <Link
            href="/auth/login?redirect=/projects"
            className="inline-flex h-9 items-center rounded-full bg-ink px-4 text-xs font-semibold uppercase tracking-[0.12em] text-white transition hover:bg-black"
          >
            {m.projects.signIn}
          </Link>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-0 flex-1 sm:max-w-sm">
          <span className="sr-only">{m.projects.search}</span>
          <ShellIcon name="search" className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-placeholder" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={m.projects.search}
            className="h-10 w-full rounded-full border border-line/50 bg-card ps-10 pe-4 text-sm text-ink outline-none placeholder:text-placeholder focus:border-ink"
          />
        </label>
        <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted">
          {m.projects.sort}
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            className="h-10 rounded-full border border-line/50 bg-card px-3 text-sm font-medium normal-case tracking-normal text-ink outline-none focus:border-ink"
          >
            {(Object.keys(m.projects.sorts) as Sort[]).map((s) => (
              <option key={s} value={s}>
                {m.projects.sorts[s]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      {shown.length > 0 ? (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {shown.map((p) => (
            <ProjectCard key={p.id} p={p} onRename={onRename} onDelete={onDelete} />
          ))}
        </div>
      ) : loading ? (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : (
        <div className="mt-6 flex flex-col items-center gap-5 rounded-[24px] border border-line/50 bg-card px-6 py-16 text-center">
          <p className="max-w-md text-sm text-muted">{query.trim() ? fmt(m.projects.noResults, { q: query.trim() }) : m.projects.empty}</p>
          {!query.trim() && <NewVideoButton />}
        </div>
      )}
    </section>
  );
}

export function NewVideoButton() {
  const m = useMessages("app");
  return (
    <Link
      href="/studio/new"
      className="inline-flex h-10 items-center gap-2 rounded-full bg-ink px-5 text-xs font-semibold uppercase tracking-[0.12em] text-white shadow-sm transition hover:bg-black"
    >
      <ShellIcon name="plus" className="h-4 w-4" />
      {m.common.newVideo}
    </Link>
  );
}

function SkeletonCard() {
  return <div className="aspect-[9/16] animate-pulse rounded-[22px] bg-card/70" aria-hidden />;
}

function ErrorNote({ children }: { children: string }) {
  return (
    <p role="alert" className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      {children}
    </p>
  );
}
