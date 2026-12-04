"use client";

import { getAudioContext } from "@/lib/studio/audio/analyze";

// Master clock for previews: plays [start, end) of a song in a loop. When audio can't start yet
// (no user gesture) the clock falls back to performance.now() so visuals still move.
export class SegmentPlayer {
  private ctx: AudioContext;
  private gain: GainNode;
  private source: AudioBufferSourceNode | null = null;
  private anchorCtx = 0; // ctx.currentTime when playback (re)started
  private anchorPerf = 0;
  private offset = 0; // segment time at anchor
  private usingAudio = false;
  playing = false;
  loop = true;
  muted = false;
  onEnded?: () => void;
  private listeners = new Set<() => void>();

  constructor(
    private buffer: AudioBuffer | null,
    private start: number,
    private end: number,
  ) {
    this.ctx = getAudioContext();
    this.gain = this.ctx.createGain();
    this.gain.connect(this.ctx.destination);
  }

  get duration() {
    return Math.max(0.1, this.end - this.start);
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
  private emit() {
    for (const fn of this.listeners) fn();
  }

  setBuffer(buffer: AudioBuffer | null) {
    const t = this.time();
    this.buffer = buffer;
    if (this.playing) this.restart(t);
  }

  setSegment(start: number, end: number) {
    this.start = start;
    this.end = end;
    if (this.playing) this.restart(Math.min(this.time(), this.duration - 0.01));
    else this.offset = Math.min(this.offset, this.duration - 0.001);
  }

  time(): number {
    if (!this.playing) return this.offset;
    const elapsed = Math.max(
      0,
      this.usingAudio ? this.ctx.currentTime - this.anchorCtx : (performance.now() - this.anchorPerf) / 1000,
    );
    const raw = this.offset + elapsed;
    if (this.loop) return raw % this.duration;
    if (raw >= this.duration) {
      this.pause();
      this.offset = this.duration;
      this.onEnded?.();
      return this.duration;
    }
    return raw;
  }

  private stopSource() {
    if (this.source) {
      this.source.onended = null;
      try {
        this.source.stop();
      } catch {}
      this.source.disconnect();
      this.source = null;
    }
  }

  private restart(t: number) {
    this.stopSource();
    this.offset = Math.max(0, Math.min(t, this.duration - 0.001));
    this.anchorPerf = performance.now();
    this.usingAudio = false;
    if (this.buffer && this.ctx.state === "running") {
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffer;
      src.loop = this.loop;
      src.loopStart = this.start;
      src.loopEnd = Math.min(this.end, this.buffer.duration);
      src.connect(this.gain);
      const when = this.ctx.currentTime + 0.03;
      src.start(when, this.start + this.offset, this.loop ? undefined : this.duration - this.offset);
      this.anchorCtx = when;
      this.usingAudio = true;
      this.source = src;
    }
  }

  // Call from a user gesture to unlock audio; switches the clock to the audio clock.
  async unlock() {
    if (this.ctx.state !== "running") {
      try {
        await this.ctx.resume();
      } catch {}
    }
    if (this.playing && !this.usingAudio) this.restart(this.time());
  }

  play() {
    if (this.playing) return;
    if (!this.loop && this.offset >= this.duration - 0.01) this.offset = 0;
    this.playing = true;
    this.restart(this.offset);
    this.gain.gain.value = this.muted ? 0 : 1;
    if (this.ctx.state !== "running") void this.unlock();
    this.emit();
  }

  pause() {
    if (!this.playing) return;
    const t = this.time();
    this.playing = false;
    this.offset = t;
    this.stopSource();
    this.emit();
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  seek(t: number) {
    const clamped = Math.max(0, Math.min(t, this.duration - 0.001));
    if (this.playing) this.restart(clamped);
    else this.offset = clamped;
    this.emit();
  }

  setMuted(m: boolean) {
    this.muted = m;
    this.gain.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.015);
    if (!m) void this.unlock();
    this.emit();
  }

  setLoop(l: boolean) {
    const t = this.time();
    this.loop = l;
    if (this.playing) this.restart(t);
    this.emit();
  }

  get audible() {
    return this.usingAudio && !this.muted;
  }

  dispose() {
    this.pause();
    this.stopSource();
    this.gain.disconnect();
    this.listeners.clear();
  }
}
