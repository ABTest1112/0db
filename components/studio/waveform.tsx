"use client";

import { useEffect, useRef, useState } from "react";
import { formatTime } from "@/lib/studio/audio/analyze";
import { fmt } from "@/lib/i18n/config";
import { useMessages } from "@/lib/i18n/client";
import { fitCanvas, useTick } from "./hooks";

export type Region = { start: number; end: number };

type Props = {
  peaks: Float32Array;
  peakRate: number; // peaks per second
  duration: number;
  region: Region;
  onRegionChange: (r: Region, done: boolean) => void;
  zoom?: number; // 1 = whole song in view
  beats?: number[];
  getPlayhead?: () => number | null; // absolute seconds
  minRegion?: number;
  maxRegion?: number;
  className?: string;
};

type Drag = { mode: "move" | "start" | "end"; x0: number; r0: Region; view: Region };

const BLUE = "37,99,235";
const HANDLE_PX = 10;

// Song waveform with a translucent blue snippet window: drag it to move, drag its edges to resize.
// Always laid out left-to-right (time runs LTR in every locale).
export function Waveform({
  peaks,
  peakRate,
  duration,
  region,
  onRegionChange,
  zoom = 1,
  beats = [],
  getPlayhead,
  minRegion = 5,
  maxRegion = 60,
  className,
}: Props) {
  const m = useMessages("setup").song;
  const ref = useRef<HTMLCanvasElement>(null);
  const drag = useRef<Drag | null>(null);
  const [cursor, setCursor] = useState("pointer");

  const viewLen = Math.max(2, Math.min(duration, duration / Math.max(1, zoom)));
  const clampStart = (s: number) => Math.max(0, Math.min(duration - viewLen, s));
  const centered = () => clampStart((region.start + region.end) / 2 - viewLen / 2);
  const [view, setView] = useState({ zoom, start: centered() });
  // Re-centre on the snippet whenever the zoom level changes.
  if (view.zoom !== zoom) setView({ zoom, start: centered() });
  const vs = clampStart(view.start);
  const ve = vs + viewLen;

  const latest = useRef({ region, vs, ve });
  useEffect(() => {
    latest.current = { region, vs, ve };
  });

  useTick(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const { region: r, vs: v0, ve: v1 } = latest.current;
    const { w, h } = fitCanvas(c, 3000);
    const dpr = w / Math.max(1, c.getBoundingClientRect().width);
    ctx.clearRect(0, 0, w, h);
    const sx = (t: number) => ((t - v0) / (v1 - v0)) * w;
    const mid = h / 2;
    const amp = h / 2 - 8 * dpr;
    const rx0 = sx(r.start);
    const rx1 = sx(r.end);

    const barW = Math.max(1, Math.round(2 * dpr));
    const gap = Math.max(1, Math.round(1.5 * dpr));
    for (let x = 0; x < w; x += barW + gap) {
      const t0 = v0 + (x / w) * (v1 - v0);
      const t1 = v0 + ((x + barW + gap) / w) * (v1 - v0);
      const i0 = Math.floor(t0 * peakRate);
      const i1 = Math.max(i0 + 1, Math.floor(t1 * peakRate));
      let pk = 0;
      for (let i = i0; i < i1 && i < peaks.length; i++) if (peaks[i] > pk) pk = peaks[i];
      const bh = Math.max(dpr, Math.min(1, pk * 1.15) * amp);
      ctx.fillStyle = x >= rx0 && x <= rx1 ? "#191a1e" : "#b9bec8";
      ctx.fillRect(x, mid - bh, barW, bh * 2);
    }

    const pxPerSec = w / (v1 - v0);
    if (beats.length > 1 && pxPerSec * (beats[1] - beats[0]) > 6 * dpr) {
      ctx.fillStyle = "rgba(25,26,30,0.18)";
      for (const b of beats) if (b >= v0 && b <= v1) ctx.fillRect(sx(b), h - 6 * dpr, Math.max(1, dpr), 4 * dpr);
    }

    // Snippet window.
    ctx.fillStyle = `rgba(${BLUE},0.14)`;
    ctx.fillRect(rx0, 0, rx1 - rx0, h);
    ctx.strokeStyle = `rgba(${BLUE},0.9)`;
    ctx.lineWidth = 2 * dpr;
    ctx.beginPath();
    ctx.roundRect(rx0 + dpr, dpr, rx1 - rx0 - 2 * dpr, h - 2 * dpr, 10 * dpr);
    ctx.stroke();
    ctx.fillStyle = `rgb(${BLUE})`;
    const hh = Math.min(h * 0.42, 34 * dpr);
    for (const x of [rx0, rx1]) {
      ctx.beginPath();
      ctx.roundRect(x - 3 * dpr, mid - hh / 2, 6 * dpr, hh, 3 * dpr);
      ctx.fill();
    }

    const ph = getPlayhead?.();
    if (ph != null && ph >= v0 && ph <= v1) {
      ctx.fillStyle = "#191a1e";
      ctx.fillRect(sx(ph) - dpr, 0, 2 * dpr, h);
    }
  });

  const keepVisible = (r: Region, v: Region) => {
    if (r.start < v.start) setView((s) => ({ ...s, start: r.start }));
    else if (r.end > v.end) setView((s) => ({ ...s, start: r.end - viewLen }));
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = ref.current!;
    const rect = c.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const toX = (t: number) => ((t - vs) / viewLen) * rect.width;
    const x0 = toX(region.start);
    const x1 = toX(region.end);
    const v = { start: vs, end: ve };
    let r0 = region;
    let mode: Drag["mode"];
    if (Math.abs(x - x0) < HANDLE_PX) mode = "start";
    else if (Math.abs(x - x1) < HANDLE_PX) mode = "end";
    else if (x > x0 && x < x1) mode = "move";
    else {
      // Click outside the window: centre it there.
      const len = region.end - region.start;
      const t = vs + (x / rect.width) * viewLen;
      const s = Math.max(0, Math.min(duration - len, t - len / 2));
      r0 = { start: s, end: s + len };
      onRegionChange(r0, false);
      mode = "move";
    }
    drag.current = { mode, x0: e.clientX, r0, view: v };
    c.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = ref.current!.getBoundingClientRect();
    const d = drag.current;
    if (!d) {
      const x = e.clientX - rect.left;
      const toX = (t: number) => ((t - vs) / viewLen) * rect.width;
      const x0 = toX(region.start);
      const x1 = toX(region.end);
      setCursor(Math.abs(x - x0) < HANDLE_PX || Math.abs(x - x1) < HANDLE_PX ? "ew-resize" : x > x0 && x < x1 ? "grab" : "pointer");
      return;
    }
    const dt = ((e.clientX - d.x0) / rect.width) * (d.view.end - d.view.start);
    let r: Region;
    if (d.mode === "move") {
      const len = d.r0.end - d.r0.start;
      const s = Math.max(0, Math.min(duration - len, d.r0.start + dt));
      r = { start: s, end: s + len };
    } else if (d.mode === "start") {
      const s = Math.max(0, Math.max(d.r0.end - maxRegion, Math.min(d.r0.end - minRegion, d.r0.start + dt)));
      r = { start: s, end: d.r0.end };
    } else {
      const en = Math.min(duration, Math.min(d.r0.start + maxRegion, Math.max(d.r0.start + minRegion, d.r0.end + dt)));
      r = { start: d.r0.start, end: en };
    }
    onRegionChange(r, false);
    keepVisible(r, { start: vs, end: ve });
  };

  const onPointerUp = () => {
    if (drag.current) onRegionChange(region, true);
    drag.current = null;
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.altKey ? 0.1 : 1;
    let r: Region | null = null;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      const dir = e.key === "ArrowRight" ? 1 : -1;
      if (e.shiftKey) {
        const end = Math.min(duration, Math.max(region.start + minRegion, Math.min(region.start + maxRegion, region.end + dir * step)));
        r = { start: region.start, end };
      } else {
        const len = region.end - region.start;
        const s = Math.max(0, Math.min(duration - len, region.start + dir * step));
        r = { start: s, end: s + len };
      }
    }
    if (!r) return;
    e.preventDefault();
    onRegionChange(r, true);
    keepVisible(r, { start: vs, end: ve });
  };

  const len = region.end - region.start;
  const snippet = fmt(m.snippet, { start: formatTime(region.start), end: formatTime(region.end), len: formatTime(len) });

  return (
    <div dir="ltr" className={className}>
      <div
        role="slider"
        tabIndex={0}
        aria-label={m.window}
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(region.start)}
        aria-valuetext={snippet}
        onKeyDown={onKeyDown}
        className="rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
      >
        <canvas
          ref={ref}
          aria-label={m.waveform}
          className="block h-28 w-full touch-none rounded-2xl bg-card-2 sm:h-32"
          style={{ cursor }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums text-muted">
        <span>{formatTime(vs)}</span>
        <span className="truncate text-ink-2">{snippet}</span>
        <span>{formatTime(ve)}</span>
      </div>
    </div>
  );
}
