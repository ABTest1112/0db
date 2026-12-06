"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import type { SegmentPlayer } from "@/lib/studio/engine/player";
import { SpecCanvas } from "../previews";
import { PhoneOverlay, type PreviewAs } from "../preview/phone-overlay";
import { HookEditor } from "../hooks-ui/hook-editor";
import { cx, Icon } from "../ui";
import { EdIcon, IconBtn, Label, PillBtn, Pills } from "./controls";
import { useEd } from "./state";

export function usePlaying(player: SegmentPlayer) {
  const sub = useCallback((cb: () => void) => player.subscribe(cb), [player]);
  return useSyncExternalStore(sub, () => player.playing, () => false);
}

export function useFullscreen() {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [isFs, setFs] = useState(false);
  useEffect(() => {
    const on = () => setFs(!!el && document.fullscreenElement === el);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, [el]);
  const toggle = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el?.requestFullscreen?.().catch(() => {});
  }, [el]);
  return { setTarget: setEl, isFs, toggle };
}
export type Fullscreen = ReturnType<typeof useFullscreen>;

export function PreviewControls({
  previewAs,
  onPreviewAs,
  maximized,
  onMaximize,
  fs,
}: {
  previewAs: PreviewAs;
  onPreviewAs: (p: PreviewAs) => void;
  maximized: boolean;
  onMaximize: () => void;
  fs: Fullscreen;
}) {
  const { m } = useEd();
  return (
    <div className="flex items-center gap-1.5">
      <Pills<PreviewAs>
        size="sm"
        label={m.preview.previewAs}
        value={previewAs}
        onChange={onPreviewAs}
        options={[
          { id: "none", label: <EdIcon name="none" className="h-3.5 w-3.5" />, title: m.preview.none },
          { id: "tiktok", label: <EdIcon name="tiktok" className="h-3.5 w-3.5" />, title: m.preview.tiktok },
          { id: "instagram", label: <EdIcon name="instagram" className="h-3.5 w-3.5" />, title: m.preview.instagram },
        ]}
      />
      <IconBtn label={fs.isFs ? m.preview.exitFullscreen : m.preview.fullscreen} onClick={fs.toggle} className="h-7 w-7">
        <EdIcon name={fs.isFs ? "exitFullscreen" : "fullscreen"} className="h-3.5 w-3.5" />
      </IconBtn>
      <IconBtn label={maximized ? m.preview.restore : m.preview.maximize} onClick={onMaximize} active={maximized} className="h-7 w-7">
        <EdIcon name={maximized ? "restore" : "maximize"} className="h-3.5 w-3.5" />
      </IconBtn>
    </div>
  );
}

const HEIGHTS = { classic: "min(66vh, 680px)", cinema: "min(78vh, 880px)", max: "min(80vh, 940px)" } as const;

export function PreviewPane({
  size,
  previewAs,
  onPreviewAs,
  maximized,
  onMaximize,
  fs,
}: {
  size: keyof typeof HEIGHTS;
  previewAs: PreviewAs;
  onPreviewAs: (p: PreviewAs) => void;
  maximized: boolean;
  onMaximize: () => void;
  fs: Fullscreen;
}) {
  const { m, spec, player, assets, live, end, commit } = useEd();
  const playing = usePlaying(player);
  const [hookOpen, setHookOpen] = useState(false);
  const { setTarget, isFs } = fs;
  const H = isFs ? "100dvh" : HEIGHTS[size];
  const hookY = spec.hook?.y ?? 0.14;

  const closeHook = () => {
    setHookOpen(false);
    if (spec.hook && !spec.hook.text.trim()) commit({ ...spec, hook: null });
    else end();
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex w-full flex-wrap items-center justify-center gap-2">
        <Label className="mb-0">{m.preview.previewAs}</Label>
        <PreviewControls previewAs={previewAs} onPreviewAs={onPreviewAs} maximized={maximized} onMaximize={onMaximize} fs={fs} />
      </div>

      <div className="relative" data-tour="preview">
        <div ref={setTarget} className={cx("flex items-center justify-center", isFs && "bg-black")}>
          <div
            dir="ltr"
            role="img"
            aria-label={m.preview.label}
            className="group relative aspect-[9/16] overflow-hidden rounded-[28px] bg-black shadow-[0_20px_50px_-20px_rgba(0,0,0,0.45)]"
            style={{ width: `min(100%, calc(${H} * 0.5625))` }}
          >
            <SpecCanvas spec={spec} assets={assets} getTime={() => player.time()} isPlaying={() => player.playing} maxWidth={isFs ? 1080 : 720} />
            <PhoneOverlay kind={previewAs} />
            <button
              type="button"
              onClick={() => setHookOpen(true)}
              aria-label={spec.hook ? m.preview.changeHook : m.preview.hookOutline}
              title={spec.hook ? m.preview.changeHook : m.preview.hookOutline}
              className={cx(
                "absolute inset-x-[8%] h-[12%] rounded-2xl border-2 border-dashed border-white/85 opacity-0 transition focus-visible:opacity-100 group-hover:opacity-100",
                hookOpen && "opacity-100",
              )}
              style={{ top: `${Math.max(0, hookY - 0.06) * 100}%` }}
            >
              {!spec.hook && (
                <span className="rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-white">
                  {m.preview.hookOutline}
                </span>
              )}
            </button>
          </div>
        </div>
        {hookOpen && (
          <div
            className="absolute left-1/2 z-30 w-[min(320px,90vw)] -translate-x-1/2 rounded-[20px] border border-line/40 bg-card p-4 shadow-2xl"
            style={{ top: `calc(${(hookY + 0.08) * 100}%)` }}
          >
            <HookEditor
              value={spec.hook?.text ?? ""}
              onChange={(text) => live({ ...spec, hook: { ...spec.hook, text } })}
              onRemove={() => {
                commit({ ...spec, hook: null });
                setHookOpen(false);
              }}
              onDone={closeHook}
              onClose={closeHook}
            />
          </div>
        )}
      </div>

      <div className="flex items-center gap-2" dir="ltr">
        <IconBtn label={m.preview.toStart} onClick={() => player.seek(0)}>
          <EdIcon name="toStart" />
        </IconBtn>
        <button
          type="button"
          onClick={() => player.toggle()}
          aria-label={playing ? m.preview.pause : m.preview.play}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-ink text-white shadow-sm hover:bg-black"
        >
          <Icon name={playing ? "pause" : "play"} className="h-4.5 w-4.5" />
        </button>
        <IconBtn label={m.preview.toEnd} onClick={() => player.seek(player.duration - 0.05)}>
          <EdIcon name="toEnd" />
        </IconBtn>
      </div>
      <PillBtn onClick={() => setHookOpen(true)}>{spec.hook ? m.preview.changeHook : m.preview.addHook}</PillBtn>
    </div>
  );
}

export function useTimeText(player: SegmentPlayer, ref: RefObject<HTMLElement | null>, format: (t: number) => string) {
  const last = useRef("");
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const s = format(player.time());
      if (s !== last.current && ref.current) {
        last.current = s;
        ref.current.textContent = s;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [player, ref, format]);
}
