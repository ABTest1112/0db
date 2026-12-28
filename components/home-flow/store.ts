"use client";

import { useEffect, useSyncExternalStore } from "react";

// Hands a dropped song from any drop zone on the home page to the inline setup flow in the hero.
export type FlowStart = { kind: "file"; file: File } | { kind: "local"; songId: string };
export type OpenFlow = FlowStart & { id: number };

let current: OpenFlow | null = null;
let seq = 0;
let hosts = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

// True when an inline flow host (the home hero) is on the page.
export function hasFlowHost() {
  return hosts > 0;
}

export function openFlow(start: FlowStart) {
  current = { ...start, id: ++seq };
  emit();
}

export function closeFlow() {
  current = null;
  emit();
}

export function useFlowStart(): OpenFlow | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}

export function useRegisterFlowHost() {
  useEffect(() => {
    hosts++;
    return () => {
      hosts--;
      current = null;
    };
  }, []);
}
