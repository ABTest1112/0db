"use client";

import { useEffect, useState, type CSSProperties, type RefObject } from "react";

export type CaptionStyle = "distressed" | "lower" | "block" | "outline" | "serif" | "stack" | "karaoke";

export type TileSpec = {
  id: string;
  palette: [string, string, string];
  leak: string;
  leak2: string;
  caption: CaptionStyle;
  accent: string;
  words: string[];
  offset: number;
  pan: number;
  delay: number;
  framing: "wide" | "close";
};

const PALETTES: [string, string, string][] = [
  ["#07090f", "#1c2a4a", "#e0533d"],
  ["#140906", "#6e3219", "#f2a65a"],
  ["#0e0518", "#4b0f5a", "#ff2bd6"],
  ["#050c09", "#1f3d2c", "#8fc98e"],
  ["#020b12", "#0d3b55", "#57c7e3"],
  ["#080808", "#353535", "#cfcfcf"],
  ["#120303", "#5c0f12", "#ff4d3d"],
  ["#120d03", "#6b4a12", "#ffd35a"],
  ["#06061a", "#23237a", "#9d8cff"],
];

const LEAKS = ["#ff7a45", "#ff2bd6", "#ffd35a", "#4dd6ff", "#ff4d3d", "#b8ff5a", "#ffffff"];

const CAPTIONS: Record<CaptionStyle, { accent: string[]; words: string[][] }> = {
  distressed: {
    accent: ["#e3261c", "#ff3b2f", "#f5f5f5"],
    words: [
      ["COUTURE", "ON", "MY", "BACK", "COUTURE", "NO", "SLEEP"],
      ["VELVET", "ROOM", "NO", "LIGHTS", "VELVET", "GONE"],
      ["PARIS", "IN", "THE", "RAIN", "PARIS", "AGAIN"],
    ],
  },
  lower: {
    accent: ["#ffffff"],
    words: [
      ["i keep it", "on my mind", "every night", "you call", "i keep it", "close"],
      ["and the city", "goes quiet", "when you're", "not around", "and the city", "sleeps"],
      ["we were young", "in the summer", "chasing all", "the lights", "we were young", "again"],
    ],
  },
  block: {
    accent: ["#ff2bd6", "#f5ff3b", "#3bffb4"],
    words: [
      ["I KNOW", "YOU", "FEEL IT", "TOO", "I KNOW", "DON'T STOP"],
      ["SAY IT", "LOUD", "ONE MORE", "TIME", "SAY IT", "NOW"],
      ["NO WAY", "BACK", "HOLD ON", "TIGHT", "NO WAY", "OUT"],
    ],
  },
  outline: {
    accent: ["#ffffff", "#ffd35a", "#57c7e3"],
    words: [
      ["LOUD", "ALIVE", "HIGHER", "GONE", "LOUD", "FREE"],
      ["RUN", "FASTER", "BURN", "BRIGHT", "RUN", "WILD"],
    ],
  },
  serif: {
    accent: ["#fff7e8", "#ffe0d6"],
    words: [
      ["heaven", "in your", "arms", "tonight", "heaven", "slowly"],
      ["slow dance", "in the", "kitchen", "light", "slow dance", "forever"],
    ],
  },
  stack: {
    accent: ["#f5ff3b", "#ff4d3d", "#57c7e3"],
    words: [
      ["NO", "WAY", "BACK", "HOME", "NO", "WAY", "OUT"],
      ["ALL", "MY", "LIFE", "ON", "THE", "LINE"],
    ],
  },
  karaoke: {
    accent: ["#ffd35a", "#3bffb4", "#ff7ad9"],
    words: [
      ["tell", "me", "what", "you", "want", "from", "me"],
      ["hold", "the", "night", "a", "little", "longer"],
    ],
  },
};

const STYLES = Object.keys(CAPTIONS) as CaptionStyle[];

// Deterministic PRNG so the server-rendered batch hydrates identically.
function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeBatch(seed: number, count: number): TileSpec[] {
  const r = mulberry32(seed);
  const pick = <T,>(arr: T[]) => arr[Math.floor(r() * arr.length)];
  const styles = [...STYLES];
  for (let i = styles.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [styles[i], styles[j]] = [styles[j], styles[i]];
  }
  return Array.from({ length: count }, (_, i) => {
    const caption = styles[i % styles.length];
    const def = CAPTIONS[caption];
    return {
      id: `${seed}-${i}`,
      palette: pick(PALETTES),
      leak: pick(LEAKS),
      leak2: pick(LEAKS),
      caption,
      accent: pick(def.accent),
      words: pick(def.words),
      offset: Math.floor(r() * 6),
      pan: 6 + Math.round(r() * 8),
      delay: -Math.round(r() * 9000),
      framing: r() > 0.5 ? "close" : "wide",
    };
  });
}

export function useBeat(ref: RefObject<HTMLElement | null>, ms = 500) {
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let visible = false;
    let id: ReturnType<typeof setInterval> | undefined;
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !id) id = setInterval(() => !document.hidden && setBeat((b) => b + 1), ms);
      if (!visible && id) {
        clearInterval(id);
        id = undefined;
      }
    });
    io.observe(el);
    return () => {
      io.disconnect();
      if (id) clearInterval(id);
    };
  }, [ref, ms]);
  return beat;
}

/** Render once per page: SVG filter used by the distressed caption style. */
export function CaptionDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
      <filter id="mk-distress" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="2" seed="3" result="noise" />
        <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -6 0 0 0 4.6" result="holes" />
        <feComposite in="SourceGraphic" in2="holes" operator="in" result="eaten" />
        <feDisplacementMap in="eaten" in2="noise" scale="2.5" />
      </filter>
    </svg>
  );
}

function Caption({ spec, beat }: { spec: TileSpec; beat: number }) {
  const n = spec.words.length;
  const i = (beat + spec.offset) % n;
  const word = spec.words[i];
  const shadow = "0 2px 12px rgba(0,0,0,.55)";

  switch (spec.caption) {
    case "distressed":
      return (
        <div className="absolute inset-x-0 top-[38%] px-[6%] text-center">
          <span
            key={beat}
            className="mk-word inline-block text-[21cqw] font-black uppercase italic leading-[0.85] tracking-[-0.05em]"
            style={{ color: spec.accent, filter: "url(#mk-distress)", textShadow: "0 0 18px rgba(0,0,0,.35)" }}
          >
            {word}
          </span>
        </div>
      );
    case "lower":
      return (
        <div className="absolute inset-x-0 bottom-[20%] px-[8%] text-center">
          <span
            key={beat}
            className="mk-word inline-block text-[11cqw] font-semibold lowercase leading-[1.05] tracking-[-0.02em]"
            style={{ color: spec.accent, textShadow: shadow }}
          >
            {word}
          </span>
        </div>
      );
    case "block":
      return (
        <div className="absolute inset-x-0 top-[44%] flex flex-wrap justify-center gap-[2cqw] px-[6%]">
          {word.split(" ").map((w, k) => (
            <span
              key={`${beat}-${k}`}
              className="mk-word inline-block px-[2.5cqw] py-[0.5cqw] text-[15cqw] font-black uppercase leading-[0.95] tracking-[-0.03em] text-black"
              style={{ background: spec.accent, animationDelay: `${k * 60}ms` }}
            >
              {w}
            </span>
          ))}
        </div>
      );
    case "outline":
      return (
        <div className="absolute inset-x-0 top-[40%] px-[4%] text-center">
          <span
            key={beat}
            className="mk-word inline-block text-[22cqw] font-black uppercase leading-none tracking-[-0.04em] text-transparent"
            style={{ WebkitTextStroke: `1.4px ${spec.accent}` } as CSSProperties}
          >
            {word}
          </span>
        </div>
      );
    case "serif":
      return (
        <div className="absolute inset-x-0 top-[30%] px-[8%] text-center">
          <span
            key={beat}
            className="mk-word inline-block font-serif text-[15cqw] italic leading-[1] tracking-[-0.02em]"
            style={{ color: spec.accent, textShadow: shadow }}
          >
            {word}
          </span>
        </div>
      );
    case "stack": {
      const recent = [spec.words[(i - 2 + n) % n], spec.words[(i - 1 + n) % n], word];
      return (
        <div className="absolute inset-x-0 top-[30%] flex flex-col items-start px-[9%]">
          {recent.map((w, k) => (
            <span
              key={`${beat}-${k}`}
              className={`text-[17cqw] font-black uppercase leading-[0.9] tracking-[-0.04em] ${k === 2 ? "mk-word" : ""}`}
              style={{ color: k === 2 ? spec.accent : "rgba(255,255,255,.9)", textShadow: shadow }}
            >
              {w}
            </span>
          ))}
        </div>
      );
    }
    case "karaoke":
      return (
        <div className="absolute inset-x-0 bottom-[18%] flex flex-wrap justify-center gap-x-[2.5cqw] px-[8%] text-center">
          {spec.words.map((w, k) => (
            <span
              key={k}
              className="text-[11cqw] font-extrabold leading-[1.1] tracking-[-0.02em] transition-colors duration-150"
              style={{ color: k <= i ? spec.accent : "rgba(255,255,255,.75)", textShadow: shadow }}
            >
              {w}
            </span>
          ))}
        </div>
      );
  }
}

export function FakeVideo({
  spec,
  beat,
  shimmer = false,
  className = "",
}: {
  spec: TileSpec;
  beat: number;
  shimmer?: boolean;
  className?: string;
}) {
  const [c0, c1, c2] = spec.palette;
  const vars = { "--pan": `${spec.pan}s`, "--d": `${spec.delay}ms`, "--len": `${spec.pan + 6}s` } as CSSProperties;

  return (
    <div
      className={`@container relative isolate aspect-[9/16] overflow-hidden rounded-[10px] bg-black ${className}`}
      style={vars}
    >
      <div
        className="mk-footage absolute inset-0"
        style={{ backgroundImage: `linear-gradient(140deg, ${c0} 0%, ${c1} 38%, ${c2} 62%, ${c1} 80%, ${c0} 100%)` }}
      />
      <div className={`mk-drift absolute inset-0 ${spec.framing === "close" ? "scale-125" : ""}`}>
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `radial-gradient(ellipse 38% 30% at 50% 78%, rgba(0,0,0,.85), transparent 70%), radial-gradient(circle at 50% 52%, rgba(0,0,0,.7) 0 9%, transparent 22%), radial-gradient(ellipse 60% 18% at 30% 22%, ${c2}55, transparent 70%)`,
          }}
        />
      </div>
      <div
        className="mk-leak absolute -left-1/4 -top-1/4 size-[90%] rounded-full mix-blend-screen blur-2xl"
        style={{ background: `radial-gradient(circle, ${spec.leak}cc, transparent 65%)` }}
      />
      <div
        className="mk-leak absolute -bottom-1/4 -right-1/4 size-[80%] rounded-full mix-blend-screen blur-2xl"
        style={{
          background: `radial-gradient(circle, ${spec.leak2}99, transparent 65%)`,
          animationDelay: `${spec.delay - 2400}ms`,
        }}
      />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(0,0,0,.65))]" />
      <div className="mk-grain" />
      <div className="mk-flicker absolute inset-0">
        <Caption spec={spec} beat={beat} />
      </div>
      <div className="absolute inset-x-[6%] bottom-[4%] h-[2px] overflow-hidden rounded-full bg-white/20">
        <div className="mk-progress h-full bg-white/80" />
      </div>
      {shimmer && (
        <>
          <div className="absolute inset-0 bg-white/30 backdrop-blur-[2px]" />
          <div className="mk-shimmer" />
        </>
      )}
    </div>
  );
}
