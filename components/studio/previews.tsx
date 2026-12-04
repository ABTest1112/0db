"use client";

import { useEffect, useMemo, useRef } from "react";
import type { CaptionStyle, Look, VideoSpec } from "@/lib/studio/types";
import { AssetManager } from "@/lib/studio/engine/assets";
import { renderFrame } from "@/lib/studio/engine/render";
import { drawCaptions } from "@/lib/studio/engine/captions";
import { drawProcedural } from "@/lib/studio/clips/procedural";
import { fontRegistry } from "@/lib/studio/fonts/registry";
import { fitCanvas, useInView, useTick } from "./hooks";
import { cx } from "./ui";

type Props = {
  spec: VideoSpec;
  getTime: () => number;
  isPlaying: () => boolean;
  className?: string;
  maxWidth?: number;
  fps?: number;
  assets?: AssetManager;
  onFrame?: (t: number) => void;
};

// Renders a VideoSpec with the shared renderer, only while on screen.
export function SpecCanvas({ spec, getTime, isPlaying, className, maxWidth = 540, fps = 30, assets: external, onFrame }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const inView = useInView(ref, "100px");
  const own = useMemo(() => (external ? null : new AssetManager("preview")), [external]);
  const assets = external ?? own!;
  const last = useRef(0);
  const fontReady = useRef("");

  useEffect(() => {
    assets.register(spec.clips);
    let alive = true;
    void assets.ensureFonts([spec.font]).then(() => {
      if (alive) fontReady.current = spec.font;
    });
    return () => {
      alive = false;
    };
  }, [assets, spec.clips, spec.font]);

  useEffect(() => {
    if (!inView) assets.release();
  }, [inView, assets]);

  useEffect(() => () => own?.dispose(), [own]);

  useTick((now) => {
    const c = ref.current;
    if (!c || !inView) return;
    if (now - last.current < 1000 / fps - 2) return;
    last.current = now;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const { w, h } = fitCanvas(c, maxWidth);
    const t = getTime();
    assets.sync(spec, t, isPlaying());
    renderFrame(ctx, spec, t, assets, w, h);
    onFrame?.(t);
  });

  return <canvas ref={ref} className={cx("block h-full w-full", className)} />;
}

export function ProceduralThumb({ clipId, className }: { clipId: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const inView = useInView(ref);
  const last = useRef(0);
  useTick((now) => {
    const c = ref.current;
    if (!c || !inView || now - last.current < 40) return;
    last.current = now;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const { w, h } = fitCanvas(c, 240);
    drawProcedural(ctx, clipId, 5 + now / 1000, w, h);
  }, inView);
  return <canvas ref={ref} className={cx("block h-full w-full", className)} />;
}

const SAMPLE_WORDS = ["make", "music", "not", "content"];

function sampleSpec(style: CaptionStyle, font: string, look: Look = "none"): VideoSpec {
  const words = SAMPLE_WORDS.map((text, i) => ({ text, start: 0.2 + i * 0.45, end: 0.6 + i * 0.45 }));
  return {
    seed: 7,
    songId: "",
    audioUrl: "",
    segment: { start: 0, end: 2.6 },
    aspect: "9:16",
    cuts: [{ start: 0, end: 2.6, clipId: "proc:night-drive:1", clipOffset: 3 }],
    lyrics: [{ text: SAMPLE_WORDS.join(" "), start: 0.2, end: 2.2, words }],
    captionStyle: style,
    look,
    framing: "fill",
    font,
    textColor: "#ffffff",
    accentColor: "#ffe600",
    captionY: style === "lower-third" ? 0.72 : 0.5,
    captionScale: 1.25,
    title: "0dB",
  };
}

// Tiny live preview for a caption style chip.
export function CaptionStyleThumb({ style, font = "Inter" }: { style: CaptionStyle; font?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const inView = useInView(ref);
  const spec = useMemo(() => sampleSpec(style, font), [style, font]);
  const last = useRef(0);
  useEffect(() => {
    void fontRegistry.ensure([font]);
  }, [font]);
  useTick((now) => {
    const c = ref.current;
    if (!c || !inView || now - last.current < 40) return;
    last.current = now;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const { w, h } = fitCanvas(c, 200);
    ctx.fillStyle = "#1c1d22";
    ctx.fillRect(0, 0, w, h);
    const t = (now / 1000) % 2.8;
    // Render as if on a 9:16 frame of the same width, centred vertically in the chip.
    const H = (w * 16) / 9;
    ctx.save();
    ctx.translate(0, h / 2 - spec.captionY * H);
    drawCaptions(ctx, spec, t, fontRegistry.get(font), w, H);
    ctx.restore();
  }, inView);
  return <canvas ref={ref} className="block h-7 w-14 rounded-md" />;
}

// Tiny live preview of a look applied to a procedural clip.
export function LookThumb({ look }: { look: Look }) {
  const spec = useMemo(() => ({ ...sampleSpec("bold-center", "Inter", look), lyrics: [] }), [look]);
  const start = useRef(0);
  return (
    <span className="block h-7 w-5 overflow-hidden rounded-[5px]">
      <SpecCanvas
        spec={spec}
        maxWidth={60}
        fps={15}
        getTime={() => {
          if (!start.current) start.current = performance.now();
          return ((performance.now() - start.current) / 1000) % 2.6;
        }}
        isPlaying={() => true}
      />
    </span>
  );
}
