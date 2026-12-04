"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { VideoSpec } from "@/lib/studio/types";
import type { StudioEnv } from "@/lib/studio/env";
import { localStore, type LocalBatch } from "@/lib/studio/local-store";
import { api, deleteBatch } from "@/lib/studio/repo";
import { SpecCanvas } from "./previews";
import { Button, Card, Eyebrow, Icon, Notice, ProgressBar, Spinner } from "./ui";

export type RemoteLibrary = {
  songs: { id: string; title: string; durationSec: number; createdAt: string; batchCount: number }[];
  batches: { id: string; name: string; songTitle: string; createdAt: string; videoCount: number; firstSpec: VideoSpec | null }[];
  exports: { used: number; limit: number; remaining: number };
  songsStored: { used: number; limit: number };
  planName: string;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function fmtDate(iso: string) {
  const d = new Date(iso);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

type Card = { id: string; name: string; songTitle: string; createdAt: string; videoCount: number; firstSpec: VideoSpec | null; local: boolean };

export function Library({ env, remote }: { env: StudioEnv; remote: RemoteLibrary | null }) {
  const router = useRouter();
  const [local, setLocal] = useState<Card[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  useEffect(() => {
    let alive = true;
    Promise.all([localStore.listBatches(), localStore.listSongs()])
      .then(([batches, songs]: [LocalBatch[], { id: string; title: string }[]]) => {
        if (!alive) return;
        const titles = new Map(songs.map((s) => [s.id, s.title]));
        setLocal(
          batches.map((b) => ({
            id: `local-${b.id}`,
            name: b.name,
            songTitle: titles.get(b.songId) ?? b.settings.songTitle ?? "Untitled",
            createdAt: new Date(b.createdAt).toISOString(),
            videoCount: b.videos.length,
            firstSpec: b.videos[0]?.spec ?? null,
            local: true,
          })),
        );
      })
      .catch(() => alive && setLocal([]));
    return () => {
      alive = false;
    };
  }, []);

  const removeBatch = async (c: Card) => {
    if (!confirm(`Delete “${c.name}”?`)) return;
    setHidden((h) => new Set(h).add(c.id));
    try {
      await deleteBatch(c.id);
      if (!c.local) router.refresh();
    } catch (e) {
      setHidden((h) => {
        const n = new Set(h);
        n.delete(c.id);
        return n;
      });
      setError(e instanceof Error ? e.message : "Couldn't delete that batch.");
    }
  };

  const removeSong = async (id: string, title: string) => {
    if (!confirm(`Delete “${title}” and every batch made from it?`)) return;
    try {
      await api(`/api/songs/${id}`, { method: "DELETE" });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't delete that song.");
    }
  };

  const remoteCards: Card[] = (remote?.batches ?? []).map((b) => ({ ...b, local: false }));
  const visibleRemote = remoteCards.filter((c) => !hidden.has(c.id));
  const visibleLocal = (local ?? []).filter((c) => !hidden.has(c.id));

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Eyebrow>Studio</Eyebrow>
          <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em] text-ink sm:text-4xl">Your batches</h1>
        </div>
        <Link
          href="/studio/new"
          className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-6 text-sm font-medium text-white shadow-sm transition hover:bg-black"
        >
          <Icon name="plus" /> New batch
        </Link>
      </div>

      {error && (
        <Notice tone="error" className="mt-6">
          {error}
        </Notice>
      )}

      {remote ? (
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <Card className="p-5">
            <div className="flex items-baseline justify-between">
              <Eyebrow>Exports this month</Eyebrow>
              <span className="text-xs text-muted">{remote.planName} plan</span>
            </div>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-ink">
              {remote.exports.used}
              <span className="text-base font-normal text-muted"> / {remote.exports.limit}</span>
            </p>
            <ProgressBar value={remote.exports.used / Math.max(1, remote.exports.limit)} className="mt-3" />
            {remote.exports.remaining === 0 && (
              <Link href="/pricing" className="mt-3 inline-block text-sm font-medium text-link">
                Upgrade for more exports →
              </Link>
            )}
          </Card>
          <Card className="p-5">
            <Eyebrow>Songs stored</Eyebrow>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-ink">
              {remote.songsStored.used}
              <span className="text-base font-normal text-muted"> / {remote.songsStored.limit}</span>
            </p>
            <ProgressBar value={remote.songsStored.used / Math.max(1, remote.songsStored.limit)} className="mt-3" />
          </Card>
        </div>
      ) : (
        <Card className="mt-8 flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <p className="font-semibold text-ink">{env.user ? "Saving to your account isn't available here" : "No account needed"}</p>
            <p className="mt-0.5 text-sm text-muted">
              {env.user
                ? "Batches are kept in this browser because file storage or the database isn't configured."
                : "Your batches live in this browser. Sign up to save them across devices and post with the Manager."}
            </p>
          </div>
          {!env.user && env.features.db && (
            <Link href="/auth/login?redirect=/studio" className="inline-flex h-10 items-center rounded-full border border-line/60 bg-card px-5 text-sm font-medium shadow-sm hover:bg-card-3">
              Sign in
            </Link>
          )}
        </Card>
      )}

      {remote && remote.songs.length > 0 && (
        <section className="mt-10">
          <Eyebrow className="mb-3">Songs</Eyebrow>
          <Card className="divide-y divide-line/20">
            {remote.songs.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-card-2 text-ink">
                  <Icon name="music" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink">{s.title}</p>
                  <p className="text-xs text-muted">
                    {fmtDate(s.createdAt)} · {s.batchCount} batch{s.batchCount === 1 ? "" : "es"}
                  </p>
                </div>
                <Link href={`/studio/new?song=${s.id}`} className="rounded-full border border-line/60 bg-card px-3.5 py-1.5 text-[13px] font-medium hover:bg-card-3">
                  New batch from this song
                </Link>
                <Button size="sm" variant="ghost" onClick={() => removeSong(s.id, s.title)} aria-label="Delete song">
                  <Icon name="trash" />
                </Button>
              </div>
            ))}
          </Card>
        </section>
      )}

      {remote && (
        <BatchGrid title="Batches" cards={visibleRemote} onDelete={removeBatch} empty="No saved batches yet. Drop a song to make your first." />
      )}

      {local === null ? (
        <div className="mt-12 flex justify-center">
          <Spinner />
        </div>
      ) : (
        (visibleLocal.length > 0 || !remote) && (
          <BatchGrid
            title={remote ? "On this device" : "Batches"}
            cards={visibleLocal}
            onDelete={removeBatch}
            empty="Nothing here yet. Drop a song and get a batch of videos in a minute."
          />
        )
      )}
    </div>
  );
}

function BatchGrid({ title, cards, onDelete, empty }: { title: string; cards: Card[]; onDelete: (c: Card) => void; empty: string }) {
  return (
    <section className="mt-10">
      <Eyebrow className="mb-3">{title}</Eyebrow>
      {cards.length ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {cards.map((c) => (
            <div key={c.id} className="group relative">
              <Link href={`/batch/${c.id}`} className="block overflow-hidden rounded-[20px] border border-line/40 bg-card transition hover:shadow-md">
                <div className="aspect-[4/5] overflow-hidden bg-black">{c.firstSpec && <MiniPreview spec={c.firstSpec} />}</div>
                <div className="p-3.5">
                  <p className="truncate text-sm font-semibold text-ink">{c.name}</p>
                  <p className="truncate text-xs text-muted">♫ {c.songTitle}</p>
                  <p className="mt-1 text-xs text-muted">
                    {fmtDate(c.createdAt)} · {c.videoCount} video{c.videoCount === 1 ? "" : "s"}
                    {c.local && " · this device"}
                  </p>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => onDelete(c)}
                aria-label="Delete batch"
                className="absolute right-2 top-2 hidden h-8 w-8 items-center justify-center rounded-full bg-white/90 text-ink shadow group-hover:flex"
              >
                <Icon name="trash" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <Card className="px-6 py-12 text-center text-sm text-muted">{empty}</Card>
      )}
    </section>
  );
}

function MiniPreview({ spec }: { spec: VideoSpec }) {
  const D = Math.max(0.5, spec.segment.end - spec.segment.start);
  return <SpecCanvas spec={spec} maxWidth={240} fps={24} getTime={() => (performance.now() / 1000) % D} isPlaying={() => true} />;
}
