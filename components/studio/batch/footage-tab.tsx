"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import type { BatchSettings, ClipSource, FootageSource } from "@/lib/studio/types";
import { useMessages } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { clipsForSource } from "@/lib/studio/engine/generate";
import { getPack, MAX_PACKS } from "@/lib/studio/packs";
import { fetchPackClips } from "@/lib/studio/packs/client";
import { PackBrowser } from "../packs/pack-browser";
import { ClipThumb } from "../previews";
import { Spinner } from "../ui";
import { PillButton } from "./dialog";
import { BIcon } from "./icons";
import { PresetsRow } from "./presets-row";
import type { PresetData } from "./presets";

type Browse = { mode: "add" } | { mode: "change"; index: number } | null;

function mergeClips(a: ClipSource[], b: ClipSource[]) {
  const ids = new Set(a.map((c) => c.id));
  return [...a, ...b.filter((c) => !ids.has(c.id))];
}

// Drop clips no remaining source uses.
function pruneClips(settings: BatchSettings): BatchSettings {
  const keep = new Set(settings.footage.flatMap((s) => clipsForSource(settings, s).map((c) => c.id)));
  return { ...settings, clips: settings.clips.filter((c) => keep.has(c.id)) };
}

export function FootageTab({
  draft,
  setDraft,
  remote,
  onApplyPreset,
}: {
  draft: BatchSettings;
  setDraft: Dispatch<SetStateAction<BatchSettings>>;
  remote: boolean;
  onApplyPreset: (data: PresetData) => void;
}) {
  const m = useMessages("batch").settings.footage;
  const [browse, setBrowse] = useState<Browse>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const packIds = draft.footage.flatMap((s) => (s.type === "pack" ? [s.packId] : []));

  const loadPack = async (packId: string, index: number | null) => {
    setLoading(packId);
    setError(null);
    try {
      const clips = (await fetchPackClips(packId)).map((c) => (c.packId ? c : { ...c, packId }));
      if (!clips.length) throw new Error(m.loadError);
      setDraft((d) => {
        const source: FootageSource = { type: "pack", packId };
        const footage = d.footage.slice();
        if (index === null) footage.push(source);
        else footage[index] = source;
        return pruneClips({ ...d, footage, clips: mergeClips(d.clips, clips) });
      });
      setBrowse(null);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : m.loadError);
    } finally {
      setLoading(null);
    }
  };

  const remove = (index: number) => setDraft((d) => pruneClips({ ...d, footage: d.footage.filter((_, i) => i !== index) }));

  const onToggle = (packId: string) => {
    if (loading || !browse) return;
    if (browse.mode === "change") {
      if (!packIds.includes(packId)) void loadPack(packId, browse.index);
      return;
    }
    const at = draft.footage.findIndex((s) => s.type === "pack" && s.packId === packId);
    if (at >= 0) {
      if (draft.footage.length > 1) remove(at);
    } else if (draft.footage.length < MAX_PACKS) void loadPack(packId, null);
  };

  if (browse) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <PillButton onClick={() => setBrowse(null)}>
            <BIcon name="chevronLeft" flip className="h-3.5 w-3.5" />
            {m.back}
          </PillButton>
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">{browse.mode === "add" ? m.browseAdd : m.browseChange}</h3>
          {loading && (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted" role="status">
              <Spinner className="h-3 w-3" />
              {m.loading}
            </span>
          )}
          {error && (
            <span className="text-xs text-red-600" role="alert">
              {error}
            </span>
          )}
        </div>
        <PackBrowser
          selected={packIds}
          max={browse.mode === "change" ? MAX_PACKS + 1 : MAX_PACKS}
          onToggle={onToggle}
          onBack={() => setBrowse(null)}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <PresetsRow
        kind="footage"
        remote={remote}
        getData={() => ({ footage: draft.footage, clips: draft.clips })}
        onApply={onApplyPreset}
      />
      <div className="flex flex-col gap-3">
        {!draft.footage.length && <p className="rounded-2xl bg-card-2 px-4 py-3 text-sm text-muted">{m.empty}</p>}
        {draft.footage.map((s, i) => {
          const clips = clipsForSource(draft, s);
          const pack = s.type === "pack" ? getPack(s.packId) : undefined;
          const name = pack?.name ?? (s.type === "pack" ? s.packId : m.ownName);
          const tagline = pack?.tagline ?? (s.type === "own" ? m.ownTagline : "");
          return (
            <div key={`${s.type}:${i}`} className="flex flex-wrap items-center gap-4 rounded-[22px] border border-line/50 p-3 sm:flex-nowrap sm:p-4">
              <div className="flex shrink-0 gap-1" dir="ltr">
                {clips.slice(0, 3).map((c) => (
                  <span key={c.id} className="block aspect-[9/16] w-11 overflow-hidden rounded-lg bg-black">
                    <ClipThumb clip={c} />
                  </span>
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">{fmt(m.collection, { n: clips.length })}</p>
                <p className="mt-0.5 truncate text-lg font-semibold tracking-tight text-ink">{name}</p>
                {tagline && <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{tagline}</p>}
                <p className="mt-1 text-xs text-muted">{s.type === "pack" ? m.packNote : m.ownNote}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                {s.type === "pack" && <PillButton onClick={() => setBrowse({ mode: "change", index: i })}>{m.change}</PillButton>}
                <PillButton onClick={() => remove(i)} disabled={draft.footage.length < 2}>
                  {m.remove}
                </PillButton>
              </div>
            </div>
          );
        })}
        {draft.footage.length < MAX_PACKS ? (
          <button
            type="button"
            onClick={() => setBrowse({ mode: "add" })}
            className="flex h-14 items-center justify-center gap-2 rounded-[22px] border-2 border-dashed border-line text-xs font-semibold uppercase tracking-[0.1em] text-ink transition hover:border-ink"
          >
            <BIcon name="plus" className="h-4 w-4" />
            {m.add}
          </button>
        ) : (
          <p className="text-xs text-muted">{m.max}</p>
        )}
      </div>
      <p className="rounded-2xl bg-card-2 px-4 py-3 text-xs leading-relaxed text-muted">{m.note}</p>
    </div>
  );
}
