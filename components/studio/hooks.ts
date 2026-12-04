"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

// One shared requestAnimationFrame loop for every small animated canvas on the page.
type Tick = (now: number) => void;
const ticks = new Set<Tick>();
let raf = 0;
function loop(now: number) {
  for (const t of ticks) t(now);
  raf = ticks.size ? requestAnimationFrame(loop) : 0;
}
export function addTick(fn: Tick) {
  ticks.add(fn);
  if (!raf) raf = requestAnimationFrame(loop);
  return () => {
    ticks.delete(fn);
  };
}

export function useTick(fn: Tick, active = true) {
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  useEffect(() => {
    if (!active) return;
    return addTick((now) => ref.current(now));
  }, [active]);
}

export function useInView<T extends Element>(ref: RefObject<T | null>, rootMargin = "200px") {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => setInView(entries.some((e) => e.isIntersecting)), { rootMargin });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, rootMargin]);
  return inView;
}

export function useElementWidth<T extends Element>(ref: RefObject<T | null>) {
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => setW(entries[0]?.contentRect.width ?? 0));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

// Size a canvas backing store to its CSS box (capped) and return the pixel size.
export function fitCanvas(canvas: HTMLCanvasElement, maxW = 2000): { w: number; h: number } {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  let w = Math.max(1, Math.round(rect.width * dpr));
  let h = Math.max(1, Math.round(rect.height * dpr));
  if (w > maxW) {
    h = Math.round((h * maxW) / w);
    w = maxW;
  }
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return { w, h };
}
