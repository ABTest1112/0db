"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatTime } from "@/lib/studio/audio/analyze";
import { fitCanvas, useTick } from "./hooks";
import { Button, Icon } from "./ui";

export type Region = { start: number; end: number };

type Props = {
  peaks: Float32Array;
  peakRate: number; // peaks per second
  duration: number;
  region: Region;
  onRegionChange: (r: Region, done: boolean) => void;
  beats?: number[];
  downbeats?: number[];
  getPlayhead?: () => number | null; // absolute seconds
  minRegion?: number;
  maxRegion?: number;
};

type Drag = { mode: "move" | "start" | "end" | "pan"; x0: number; r0: Region; v0: Region };

// Zoomable waveform with a draggable/resizable selection window.
export function Waveform({
  peaks,
  peakRate,
  duration,
  region,
  onRegionChange,
  beats = [],
  downbeats = [],
  getPlayhead,
  minRegion = 3,
  maxRegion = 90,
}: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState<Region>({ start: 0, end: duration });
  const drag = useRef<Drag | null>(null);
  const [cursor, setCursor] = useState("default");

  const clampView = useCallback(
    (v: Region): Region => {
      const len = Math.max(2, Math.min(duration, v.end - v.start));
      const s = Math.max(0, Math.min(duration - len, v.start));
      return { start: s, end: s + len };
    },
    [duration],
  );

  const xToTime = (x: number, width: number) => view.start + (x / width) * (view.end - view.start);
  const timeToX = (t: number, width: number) => ((t - view.start) / (view.end - view.start)) * width;

  useTick(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const { w, h } = fitCanvas(c, 3000);
    const dpr = w / Math.max(1, c.getBoundingClientRect().width);
    ctx.clearRect(0, 0, w, h);
    const top = 18 * dpr;
    const mid = top + (h - top) / 2;
    const amp = (h - top) / 2 - 4 * dpr;
    const sx = (t: number) => ((t - view.start) / (view.end - view.start)) * w;
    const rx0 = sx(region.start);
    const rx1 = sx(region.end);

    ctx.fillStyle = "rgba(25,26,30,0.06)";
    ctx.fillRect(rx0, 0, rx1 - rx0, h);

    // Waveform bars.
    const barW = Math.max(1, Math.round(2 * dpr));
    const gap = Math.max(1, Math.round(1 * dpr));
    for (let x = 0; x < w; x += barW + gap) {
      const t0 = view.start + (x / w) * (view.end - view.start);
      const t1 = view.start + ((x + barW + gap) / w) * (view.end - view.start);
      const i0 = Math.floor(t0 * peakRate);
      const i1 = Math.max(i0 + 1, Math.floor(t1 * peakRate));
      let m = 0;
      for (let i = i0; i < i1 && i < peaks.length; i++) if (peaks[i] > m) m = peaks[i];
      const bh = Math.max(dpr, Math.min(1, m * 1.1) * amp);
      const inside = x >= rx0 && x <= rx1;
      ctx.fillStyle = inside ? "#191a1e" : "#aab0bb";
      ctx.fillRect(x, mid - bh, barW, bh * 2);
    }

    // Beat ticks.
    const pxPerSec = w / (view.end - view.start);
    if (pxPerSec * (beats[1] - beats[0] || 0.5) > 4 * dpr) {
      const down = new Set(downbeats.map((d) => Math.round(d * 100)));
      for (const b of beats) {
        if (b < view.start || b > view.end) continue;
        const x = sx(b);
        const isDown = down.has(Math.round(b * 100));
        ctx.fillStyle = isDown ? "#191a1e" : "#9ea6b4";
        ctx.fillRect(x, isDown ? 2 * dpr : 7 * dpr, Math.max(1, dpr), isDown ? 12 * dpr : 7 * dpr);
      }
    }

    // Region handles.
    ctx.fillStyle = "#191a1e";
    ctx.fillRect(rx0 - dpr, 0, 2 * dpr, h);
    ctx.fillRect(rx1 - dpr, 0, 2 * dpr, h);
    const hh = 22 * dpr;
    for (const x of [rx0, rx1]) {
      ctx.beginPath();
      ctx.roundRect(x - 4 * dpr, mid - hh / 2, 8 * dpr, hh, 4 * dpr);
      ctx.fill();
    }

    const ph = getPlayhead?.();
    if (ph != null && ph >= view.start && ph <= view.end) {
      ctx.fillStyle = "#1d4ed8";
      ctx.fillRect(sx(ph) - dpr / 2, 0, Math.max(1, dpr * 1.5), h);
    }
  });

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = ref.current!;
    const rect = c.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const x0 = timeToX(region.start, rect.width);
    const x1 = timeToX(region.end, rect.width);
    let mode: Drag["mode"];
    if (Math.abs(x - x0) < 8) mode = "start";
    else if (Math.abs(x - x1) < 8) mode = "end";
    else if (x > x0 && x < x1) mode = "move";
    else if (e.shiftKey) mode = "pan";
    else {
      // Click outside: move the window there.
      const len = region.end - region.start;
      const t = xToTime(x, rect.width);
      const s = Math.max(0, Math.min(duration - len, t - len / 2));
      const r = { start: s, end: s + len };
      onRegionChange(r, false);
      mode = "move";
      drag.current = { mode, x0: e.clientX, r0: r, v0: view };
      c.setPointerCapture(e.pointerId);
      return;
    }
    drag.current = { mode, x0: e.clientX, r0: region, v0: view };
    c.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = ref.current!;
    const rect = c.getBoundingClientRect();
    const d = drag.current;
    if (!d) {
      const x = e.clientX - rect.left;
      const x0 = timeToX(region.start, rect.width);
      const x1 = timeToX(region.end, rect.width);
      setCursor(Math.abs(x - x0) < 8 || Math.abs(x - x1) < 8 ? "ew-resize" : x > x0 && x < x1 ? "grab" : "pointer");
      return;
    }
    const dt = ((e.clientX - d.x0) / rect.width) * (d.v0.end - d.v0.start);
    if (d.mode === "pan") {
      setView(clampView({ start: d.v0.start - dt, end: d.v0.end - dt }));
      return;
    }
    let r: Region;
    if (d.mode === "move") {
      const len = d.r0.end - d.r0.start;
      const s = Math.max(0, Math.min(duration - len, d.r0.start + dt));
      r = { start: s, end: s + len };
    } else if (d.mode === "start") {
      const s = Math.max(0, Math.min(d.r0.end - minRegion, Math.max(d.r0.end - maxRegion, d.r0.start + dt)));
      r = { start: s, end: d.r0.end };
    } else {
      const en = Math.min(duration, Math.max(d.r0.start + minRegion, Math.min(d.r0.start + maxRegion, d.r0.end + dt)));
      r = { start: d.r0.start, end: en };
    }
    onRegionChange(r, false);
  };

  const onPointerUp = () => {
    if (drag.current && drag.current.mode !== "pan") onRegionChange(region, true);
    drag.current = null;
  };

  // Ctrl/⌘ + wheel zooms around the cursor; plain horizontal wheel pans.
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const onWheel = (e: WheelEvent) => {
      const rect = c.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setView((v) => {
          const t = v.start + ((e.clientX - rect.left) / rect.width) * (v.end - v.start);
          const k = Math.exp(e.deltaY * 0.0025);
          return clampView({ start: t - (t - v.start) * k, end: t + (v.end - t) * k });
        });
      } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        setView((v) => {
          const dt = (e.deltaX / rect.width) * (v.end - v.start);
          return clampView({ start: v.start + dt, end: v.end + dt });
        });
      }
    };
    c.addEventListener("wheel", onWheel, { passive: false });
    return () => c.removeEventListener("wheel", onWheel);
  }, [clampView]);

  const zoom = (k: number) => {
    const center = (region.start + region.end) / 2;
    setView((v) => clampView({ start: center - ((v.end - v.start) * k) / 2, end: center + ((v.end - v.start) * k) / 2 }));
  };

  return (
    <div>
      <canvas
        ref={ref}
        className="block h-36 w-full touch-none rounded-2xl bg-card-3"
        style={{ cursor }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />
      <div className="mt-2 flex items-center justify-between text-xs text-muted">
        <span className="tabular-nums">
          {formatTime(view.start)} – {formatTime(view.end)}
        </span>
        <span className="hidden sm:inline">Drag the window · edges to resize · ⌘/Ctrl + scroll to zoom</span>
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" onClick={() => zoom(0.5)} aria-label="Zoom in">
            <Icon name="plus" />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => zoom(2)} aria-label="Zoom out">
            <span className="block h-0.5 w-3 rounded bg-current" />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setView({ start: 0, end: duration })}>
            Fit
          </Button>
        </div>
      </div>
    </div>
  );
}
