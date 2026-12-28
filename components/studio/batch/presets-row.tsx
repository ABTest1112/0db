"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMessages } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { cx } from "../ui";
import { PillButton } from "./dialog";
import { BIcon } from "./icons";
import { presetStore, type PresetData, type SavedPreset } from "./presets";

// "PRESETS (n) ▾" · "SAVE AS PRESET…" · "USE RECENT"
export function PresetsRow({
  kind,
  remote,
  getData,
  onApply,
}: {
  kind: "variations" | "footage";
  remote: boolean;
  getData: () => PresetData;
  onApply: (data: PresetData) => void;
}) {
  const m = useMessages("batch").settings.presets;
  const store = useMemo(() => presetStore(remote), [remote]);
  const [list, setList] = useState<SavedPreset[]>([]);
  const [menu, setMenu] = useState(false);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    store.list(kind).then(
      (l) => alive && setList(l),
      () => alive && setNote(m.error),
    );
    return () => {
      alive = false;
    };
  }, [store, kind, m.error]);

  useEffect(() => {
    if (!menu && !naming) return;
    const onDown = (e: PointerEvent) => {
      if (box.current?.contains(e.target as Node)) return;
      setMenu(false);
      setNaming(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [menu, naming]);

  const apply = (p: SavedPreset) => {
    onApply(p.data);
    setMenu(false);
    setNote(m.applied);
  };

  const save = async () => {
    const n = name.trim();
    if (!n) return;
    try {
      const p = await store.save(kind, n.slice(0, 80), getData());
      setList((l) => [p, ...l]);
      setNaming(false);
      setName("");
      setNote(fmt(m.saved, { name: n }));
    } catch {
      setNote(m.saveError);
    }
  };

  const remove = async (p: SavedPreset) => {
    setList((l) => l.filter((x) => x.id !== p.id));
    await store.remove(p.id).catch(() => setList((l) => [p, ...l]));
  };

  const loadRecent = async () => {
    try {
      const [p] = await store.list("recent");
      const data = kind === "footage" ? p?.data.footage && p.data : p?.data.settings && p.data;
      if (p && data) apply(p);
      else setNote(m.recentNone);
    } catch {
      setNote(m.error);
    }
  };

  return (
    <div ref={box} className="relative flex flex-wrap items-center gap-2">
      <div className="relative">
        <PillButton onClick={() => setMenu(!menu)} aria-expanded={menu} aria-haspopup="menu">
          {m.label}
          <span className="tabular-nums text-muted">{list.length}</span>
          <BIcon name="chevronDown" className="h-3.5 w-3.5" />
        </PillButton>
        {menu && (
          <div role="menu" className="absolute start-0 top-11 z-20 w-72 rounded-2xl border border-line/50 bg-card p-1.5 shadow-xl">
            {!list.length ? (
              <p className="px-3 py-2 text-xs text-muted">{m.empty}</p>
            ) : (
              list.map((p) => (
                <div key={p.id} className="flex items-center gap-1 rounded-xl hover:bg-card-2">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => apply(p)}
                    aria-label={fmt(m.apply, { name: p.name })}
                    className="min-w-0 flex-1 truncate px-3 py-2 text-start text-sm text-ink"
                  >
                    {p.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(p)}
                    aria-label={fmt(m.delete, { name: p.name })}
                    title={fmt(m.delete, { name: p.name })}
                    className="me-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted hover:bg-black/5 hover:text-ink"
                  >
                    <BIcon name="x" className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
      <div className="relative">
        <PillButton onClick={() => setNaming(!naming)} aria-expanded={naming}>
          {kind === "footage" ? m.saveGroup : m.saveAs}
        </PillButton>
        {naming && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
            className="absolute start-0 top-11 z-20 flex w-72 flex-col gap-2 rounded-2xl border border-line/50 bg-card p-3 shadow-xl"
          >
            <label className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              {kind === "footage" ? m.groupTitle : m.nameTitle}
              <input
                autoFocus
                dir="auto"
                value={name}
                maxLength={80}
                placeholder={m.namePlaceholder}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    setNaming(false);
                  }
                }}
                className="mt-1.5 h-10 w-full rounded-xl border border-line/60 px-3 text-sm font-normal normal-case tracking-normal text-ink outline-none focus:border-ink"
              />
            </label>
            <PillButton type="submit" variant="black" disabled={!name.trim()} className="self-end">
              {m.nameSave}
            </PillButton>
          </form>
        )}
      </div>
      <PillButton onClick={() => void loadRecent()}>{m.useRecent}</PillButton>
      {note && (
        <span className={cx("text-xs text-muted")} role="status">
          {note}
        </span>
      )}
    </div>
  );
}
