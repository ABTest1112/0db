"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { fmt } from "@/lib/i18n/config";
import { useMessages } from "@/lib/i18n/client";
import { MAX_PACKS, SCENE_PACKS } from "@/lib/studio/packs";
import { fetchPackCatalog, invalidateOwnSets, listOwnSets, type OwnSet, type PackCatalogEntry } from "@/lib/studio/packs/client";
import { getClientEnv } from "@/lib/studio/repo";
import type { PackCategory } from "@/lib/studio/types";
import { cx } from "../ui";
import { MakePackDialog } from "./make-pack";
import { PackTile, type TilePreview } from "./pack-tile";

// ---- favourites (localStorage) ----
const FAV_KEY = "0db:pack-favs";
const favListeners = new Set<() => void>();
function subscribeFavs(fn: () => void) {
  favListeners.add(fn);
  const onStorage = (e: StorageEvent) => e.key === FAV_KEY && fn();
  window.addEventListener("storage", onStorage);
  return () => {
    favListeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}
function readFavs() {
  try {
    return localStorage.getItem(FAV_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}
function toggleFav(id: string) {
  let list: string[] = [];
  try {
    list = JSON.parse(readFavs()) as string[];
  } catch {}
  const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify(next));
  } catch {}
  favListeners.forEach((fn) => fn());
}

type Props = {
  selected: string[]; // pack ids and "own:<set>" ids
  max?: number;
  onToggle: (packId: string) => void;
  onBack?: () => void; // shows "← Back to my own clips"
  remote?: boolean; // own sets from the account (true) or this browser (false); detected when omitted
};

// Scene-pack grid: curated looks, stock footage and the user's own saved sets. Up to `max` picks.
export function PackBrowser({ selected, max = MAX_PACKS, onToggle, onBack, remote }: Props) {
  const m = useMessages("setup");
  const t = m.packs;
  const [catalog, setCatalog] = useState<PackCatalogEntry[] | null>(null);
  const [sets, setSets] = useState<OwnSet[] | null>(null);
  const [isRemote, setIsRemote] = useState(!!remote);
  const [setsVersion, setSetsVersion] = useState(0);
  const [making, setMaking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const favRaw = useSyncExternalStore(subscribeFavs, readFavs, () => "[]");
  const favs = useMemo(() => {
    try {
      return new Set(JSON.parse(favRaw) as string[]);
    } catch {
      return new Set<string>();
    }
  }, [favRaw]);

  useEffect(() => {
    let alive = true;
    fetchPackCatalog().then((c) => alive && setCatalog(c));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    (remote !== undefined ? Promise.resolve(remote) : getClientEnv().then((e) => e.canSave, () => false))
      .then((r) => {
        if (alive) setIsRemote(r);
        return listOwnSets(r);
      })
      .then((list) => alive && setSets(list))
      .catch(() => alive && setSets([]));
    return () => {
      alive = false;
    };
  }, [remote, setsVersion]);

  const packs: PackCatalogEntry[] = catalog ?? SCENE_PACKS.map((p) => ({ ...p, preview: null }));
  const full = selected.length >= max;

  const toggle = (id: string) => {
    if (!selected.includes(id) && full) {
      setNotice(fmt(t.full, { max }));
      return;
    }
    setNotice(null);
    onToggle(id);
  };

  const previewOf = (p: PackCatalogEntry): TilePreview => {
    if (!p.preview) return null;
    if (p.preview.source === "procedural" || !p.preview.url) return { kind: "proc", clipId: p.preview.clipId };
    return { kind: "video", url: p.preview.url, poster: p.preview.thumbnailUrl };
  };

  const section = (category: PackCategory, title: string, badge?: boolean) => (
    <section className="mt-7 first:mt-0">
      <h3 className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
        {title}
        {badge && <span className="rounded-full bg-ink px-1.5 py-px text-[9px] font-bold tracking-[0.1em] text-white">{t.isNew}</span>}
      </h3>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {packs
          .filter((p) => p.category === category)
          .map((p) => (
            <PackTile
              key={p.id}
              name={p.name}
              tagline={(m.taglines as Record<string, string>)[p.id] ?? p.tagline}
              isNew={p.isNew}
              count={p.clipCount}
              preview={previewOf(p)}
              selected={selected.includes(p.id)}
              blocked={full && !selected.includes(p.id)}
              fav={favs.has(p.id)}
              onFav={() => toggleFav(p.id)}
              onToggle={() => toggle(p.id)}
            />
          ))}
      </div>
    </section>
  );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{t.sub}</p>
        <span
          className={cx(
            "inline-flex h-7 items-center rounded-full px-3 text-[11px] font-semibold uppercase tracking-[0.1em]",
            selected.length ? "bg-ink text-white" : "border border-line/60 bg-card text-muted",
          )}
          aria-live="polite"
        >
          {fmt(t.picked, { n: selected.length, max })}
        </span>
      </div>
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-2 transition hover:text-ink"
        >
          <svg viewBox="0 0 24 24" className="size-3.5 rtl:-scale-x-100" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
          {t.backOwn}
        </button>
      )}
      {notice && (
        <p role="status" className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {notice}
        </p>
      )}

      <div className="mt-5">
        {section("curated", t.curated, true)}
        {section("stock", t.stock)}
        <section className="mt-7">
          <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.scenepacks}</h3>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => setMaking(true)}
              className="group flex aspect-[3/4] flex-col items-center justify-center gap-3 rounded-[18px] border-2 border-dashed border-line/80 bg-card-2/60 p-4 text-center transition hover:-translate-y-0.5 hover:border-ink hover:bg-card-3"
            >
              <span className="inline-flex size-11 items-center justify-center rounded-full bg-ink text-white transition group-hover:scale-105">
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </span>
              <span className="text-sm font-semibold leading-tight tracking-[-0.01em] text-ink">{t.makeOwn}</span>
              <span className="text-[11px] leading-snug text-muted">{t.makeOwnBody}</span>
            </button>
            {sets?.map((s) => (
              <PackTile
                key={s.id}
                name={s.name}
                count={s.clips.length}
                preview={s.clips[0] ? { kind: "clip", clip: s.clips[0] } : null}
                selected={selected.includes(s.id)}
                blocked={full && !selected.includes(s.id)}
                onToggle={() => toggle(s.id)}
              />
            ))}
          </div>
        </section>
      </div>
      <p className="mt-6 text-[11px] text-muted">{t.credit}</p>
      <MakePackDialog
        open={making}
        onClose={() => setMaking(false)}
        remote={isRemote}
        onCreated={(id) => {
          setMaking(false);
          invalidateOwnSets();
          setSetsVersion((v) => v + 1);
          if (!selected.includes(id) && !full) onToggle(id);
        }}
      />
    </div>
  );
}
