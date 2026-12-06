"use client";
// "Make your own font": the parametric caption style builder, plus the per-video lyric colour swatches.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Appear, CaptionStyleDef, CaseMode, FontFace as FaceId } from "@/lib/studio/types";
import { useLocale, useMessages } from "@/lib/i18n/client";
import type { Dictionary } from "@/lib/i18n/messages";
import { BUILDER_FACES, MORE_FACES, faceLabel } from "@/lib/studio/fonts/faces";
import { FontError, fontFaceId, listMyFonts, saveMyFont, uploadFontFile, type MyFont } from "@/lib/studio/fonts/client";
import { isRtlText, lineOverflows } from "@/lib/studio/captions/draw";
import { CAPTION_PRESETS } from "@/lib/studio/captions/presets";
import { PresetGrid, StyleCanvas } from "./preset-tile";
import { Icon, Spinner, Toggle, cx } from "../ui";

export type StyleBuilderProps = {
  initial: CaptionStyleDef;
  sampleText?: string;
  onChange?: (style: CaptionStyleDef) => void;
  onUse: (style: CaptionStyleDef) => void;
  onSave?: (style: CaptionStyleDef, name: string) => void | Promise<void>;
  onCancel: () => void;
  // "library" (fonts page): the primary action saves instead of applying to a video.
  mode?: "video" | "library";
  initialName?: string;
  className?: string;
};

type FontsMsgs = Dictionary["fonts"];

const noop = () => () => {};
const useMounted = () => useSyncExternalStore(noop, () => true, () => false);

let measureCanvas: HTMLCanvasElement | null = null;
function measureCtx() {
  measureCanvas ??= document.createElement("canvas");
  return measureCanvas.getContext("2d");
}

function useHistory(initial: CaptionStyleDef) {
  const [h, setH] = useState({ past: [] as CaptionStyleDef[], present: initial, future: [] as CaptionStyleDef[] });
  const last = useRef<{ key: string; at: number } | null>(null);
  const set = (patch: Partial<CaptionStyleDef>, key = "") => {
    const now = Date.now();
    // Slider drags collapse into one undo step.
    const merge = !!key && last.current?.key === key && now - last.current.at < 700;
    last.current = { key, at: now };
    setH((cur) => ({ past: merge ? cur.past : [...cur.past.slice(-80), cur.present], present: { ...cur.present, ...patch }, future: [] }));
  };
  const replace = (style: CaptionStyleDef) => {
    last.current = null;
    setH((cur) => ({ past: [...cur.past.slice(-80), cur.present], present: style, future: [] }));
  };
  const undo = () => {
    last.current = null;
    setH((cur) => (cur.past.length ? { past: cur.past.slice(0, -1), present: cur.past[cur.past.length - 1], future: [cur.present, ...cur.future] } : cur));
  };
  const redo = () => {
    last.current = null;
    setH((cur) => (cur.future.length ? { past: [...cur.past, cur.present], present: cur.future[0], future: cur.future.slice(1) } : cur));
  };
  return { style: h.present, set, replace, undo, redo, canUndo: h.past.length > 0, canRedo: h.future.length > 0 };
}

const CONIC = "conic-gradient(from 0deg, #ff3b3b, #ffd23b, #3bff6b, #3bd8ff, #6b3bff, #ff3bd8, #ff3b3b)";

function Swatch({ color, label, selected, onClick }: { color: string; label: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={selected}
      onClick={onClick}
      className={cx(
        "h-7 w-7 shrink-0 rounded-full border border-black/15 transition",
        selected ? "ring-2 ring-ink ring-offset-2 ring-offset-card" : "hover:scale-110",
      )}
      style={{ background: color === "rainbow" ? CONIC : color }}
    />
  );
}

function CustomColor({ value, onChange, label, selected }: { value: string; onChange: (c: string) => void; label: string; selected: boolean }) {
  const hex = /^#[0-9a-f]{6}$/i.test(value) ? value : "#ffffff";
  return (
    <label
      title={label}
      className={cx(
        "relative grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-full border border-black/15",
        selected ? "ring-2 ring-ink ring-offset-2 ring-offset-card" : "hover:scale-110",
      )}
      style={{ background: selected ? hex : CONIC }}
    >
      <span className="sr-only">{label}</span>
      <Icon name="plus" className={cx("h-3.5 w-3.5", selected ? "mix-blend-difference text-white" : "text-white drop-shadow")} />
      <input type="color" value={hex} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
    </label>
  );
}

type Sw = { c: string; n: keyof FontsMsgs["colors"] };

function SwatchRow({ value, options, onChange, m }: { value: string; options: Sw[]; onChange: (c: string) => void; m: FontsMsgs }) {
  const known = options.some((o) => o.c.toLowerCase() === value.toLowerCase());
  return (
    <div className="flex flex-wrap items-center gap-2">
      {options.map((o) => (
        <Swatch key={o.c} color={o.c} label={m.colors[o.n]} selected={o.c.toLowerCase() === value.toLowerCase()} onClick={() => onChange(o.c)} />
      ))}
      <CustomColor value={value} onChange={onChange} label={m.colors.custom} selected={!known && value !== "transparent"} />
    </div>
  );
}

const FILLS: Sw[] = [
  { c: "#ffffff", n: "white" },
  { c: "#3a3b40", n: "darkGrey" },
  { c: "#f7e6ac", n: "cream" },
  { c: "#f80000", n: "red" },
  { c: "#ffdd3d", n: "yellow" },
  { c: "#9ef0c8", n: "mint" },
  { c: "rainbow", n: "rainbow" },
];
const LINE_COLORS: Sw[] = [
  { c: "#000000", n: "black" },
  { c: "#ffffff", n: "white" },
  { c: "#3a3b40", n: "darkGrey" },
  { c: "#f80000", n: "red" },
  { c: "#ffdd3d", n: "yellow" },
];
const LYRIC_COLORS: Sw[] = [
  { c: "#ffffff", n: "white" },
  { c: "#000000", n: "black" },
  { c: "#ffdd3d", n: "yellow" },
  { c: "#ff8a1f", n: "orange" },
  { c: "#f80000", n: "red" },
  { c: "#ff5fa2", n: "pink" },
  { c: "#35d06e", n: "green" },
  { c: "#3b82f6", n: "blue" },
  { c: "#9b5cff", n: "purple" },
  { c: "rainbow", n: "rainbow" },
];

function Label({ children }: { children: ReactNode }) {
  return <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{children}</h3>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-line/40 pt-4 first:border-t-0 first:pt-0">
      <Label>{title}</Label>
      {children}
    </section>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  display,
  disabled,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  display: string;
  disabled?: boolean;
}) {
  return (
    <label className={cx("grid grid-cols-[76px_minmax(0,1fr)_64px] items-center gap-3", disabled && "opacity-45")}>
      <span className="text-[13px] text-ink-2">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1 w-full cursor-pointer accent-ink disabled:cursor-not-allowed"
      />
      <span dir="ltr" className="text-end text-[12px] tabular-nums text-muted">
        {display}
      </span>
    </label>
  );
}

function OptionTile({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        "flex flex-col items-center gap-1.5 rounded-[14px] border px-2 py-2.5 text-[11px] font-medium leading-tight transition",
        active ? "border-ink bg-ink text-white" : "border-line/50 bg-card-2 text-ink-2 hover:border-line-strong hover:text-ink",
      )}
    >
      <svg viewBox="0 0 32 20" className="h-5 w-8 rtl:-scale-x-100" fill="currentColor" aria-hidden>
        {icon}
      </svg>
      {label}
    </button>
  );
}

const ICONS = {
  word: <rect x="10" y="7" width="12" height="6" rx="2" />,
  build: (
    <>
      <rect x="2" y="7" width="7" height="6" rx="2" />
      <rect x="11" y="7" width="8" height="6" rx="2" opacity=".6" />
      <rect x="21" y="7" width="9" height="6" rx="2" opacity=".3" />
    </>
  ),
  line: <rect x="2" y="7" width="28" height="6" rx="2" />,
  fixed: (
    <>
      <rect x="6" y="3" width="20" height="5" rx="2" />
      <rect x="6" y="12" width="20" height="5" rx="2" opacity=".5" />
    </>
  ),
  moving: (
    <>
      <rect x="1" y="3" width="18" height="5" rx="2" />
      <rect x="13" y="12" width="18" height="5" rx="2" opacity=".5" />
    </>
  ),
  one: <rect x="2" y="7" width="28" height="6" rx="2" />,
  stack: (
    <>
      <rect x="7" y="1" width="18" height="5" rx="2" />
      <rect x="5" y="7.5" width="22" height="5" rx="2" />
      <rect x="9" y="14" width="14" height="5" rx="2" />
    </>
  ),
};

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid h-9 w-9 place-items-center rounded-full border border-line/60 bg-card text-ink-2 transition hover:bg-card-3 hover:text-ink disabled:opacity-40"
    >
      {children}
    </button>
  );
}

const pill = "inline-flex h-9 items-center justify-center gap-2 rounded-full px-4 text-[11px] font-semibold uppercase tracking-[0.12em] transition disabled:opacity-45";

export function StyleBuilder({ initial, sampleText, onChange, onUse, onSave, onCancel, mode = "video", initialName, className }: StyleBuilderProps) {
  const m = useMessages("fonts");
  const b = m.builder;
  const locale = useLocale();
  const mounted = useMounted();
  const { style, set, replace, undo, redo, canUndo, canRedo } = useHistory(initial);

  const [sample, setSample] = useState<"given" | "en" | "he">(sampleText ? "given" : locale === "he" ? "he" : "en");
  const text = sample === "given" && sampleText ? sampleText : sample === "he" ? b.sampleHe : b.sampleEn;
  const sampleHebrew = isRtlText(text);

  const [files, setFiles] = useState<MyFont[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const [panel, setPanel] = useState<null | "presets" | "save">(null);
  const [name, setName] = useState(initialName ?? "");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const onChangeRef = useRef(onChange);
  const first = useRef(true);
  useEffect(() => {
    onChangeRef.current = onChange;
  });
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    onChangeRef.current?.(style);
  }, [style]);

  useEffect(() => {
    let alive = true;
    listMyFonts()
      .then((list) => alive && setFiles(list.filter((f) => f.fileUrl)))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const overflow = mounted && (() => {
    const ctx = measureCtx();
    return ctx ? lineOverflows(ctx, style, text) : false;
  })();

  const pickFace = (v: string) => {
    if (v === "__upload") {
      fileInput.current?.click();
      return;
    }
    set({ face: v as FaceId });
  };

  const upload = async (file: File) => {
    setError(null);
    setUploading(true);
    try {
      const font = await uploadFontFile(file);
      setFiles((l) => [font, ...l.filter((f) => f.id !== font.id)]);
      set({ face: fontFaceId(font) });
    } catch (e) {
      setError(e instanceof FontError ? m.errors[e.code] : m.errors.upload);
    }
    setUploading(false);
  };

  const save = async () => {
    const n = name.trim() || b.namePlaceholder;
    setSaving(true);
    setNotice(null);
    try {
      if (onSave) {
        await onSave(style, n);
        setNotice(b.saved);
      } else {
        const f = await saveMyFont(n, style);
        setNotice(f.local ? b.savedLocal : b.saved);
      }
      setPanel(null);
    } catch {
      setNotice(b.saveError);
    }
    setSaving(false);
  };

  const faceKnown = BUILDER_FACES.includes(style.face as never) || MORE_FACES.includes(style.face as never) || files.some((f) => fontFaceId(f) === style.face);
  const num = (v: number, d = 2) => v.toFixed(d);
  const off = (v: number, s: string) => (v === 0 ? b.off : s);

  const cases: { id: CaseMode; label: string; title: string }[] = [
    { id: "as-is", label: "Aa", title: b.caseAsIs },
    { id: "upper", label: "AA", title: b.caseUpper },
    { id: "lower", label: "aa", title: b.caseLower },
  ];
  const appears: { id: Appear; label: string; icon: ReactNode }[] = [
    { id: "word", label: b.oneWord, icon: ICONS.word },
    { id: "build", label: b.buildingUp, icon: ICONS.build },
    { id: "line", label: b.wholeLine, icon: ICONS.line },
  ];

  return (
    <div className={cx("relative rounded-[24px] border border-line/50 bg-card p-4 sm:p-5", className)}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold tracking-tight text-ink">{b.title}</h2>
        <button type="button" onClick={onCancel} className={cx(pill, "h-8 border border-line/60 text-ink-2 hover:bg-card-3 hover:text-ink")}>
          {b.cancel}
        </button>
      </div>

      <div className="relative mt-4 h-[136px] overflow-hidden rounded-[18px] bg-black">
        <StyleCanvas style={style} text={text} />
        <div className="absolute bottom-2 end-2 flex gap-1 rounded-full bg-white/10 p-0.5 backdrop-blur" role="group" aria-label={b.sampleLang}>
          {(["en", "he"] as const).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={sampleHebrew === (l === "he")}
              onClick={() => setSample(l)}
              className={cx(
                "rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition",
                sampleHebrew === (l === "he") ? "bg-white text-black" : "text-white/75 hover:text-white",
              )}
            >
              {b[l]}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 grid gap-6 md:grid-cols-[minmax(0,1fr)_210px]">
        <div className="space-y-4">
          <section className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-3">
            <Label>{b.face}</Label>
            <div className="flex items-center gap-2">
              <select
                value={faceKnown ? style.face : "__current"}
                onChange={(e) => pickFace(e.target.value)}
                disabled={uploading}
                className="h-9 w-full min-w-0 rounded-full border border-line/60 bg-card-2 px-3.5 text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink"
              >
                {!faceKnown && <option value="__current">{faceLabel(style.face) || b.yourFonts}</option>}
                <optgroup label={b.builtIn}>
                  {BUILDER_FACES.map((f) => (
                    <option key={f} value={f}>
                      {faceLabel(f)}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={b.moreFaces}>
                  {MORE_FACES.map((f) => (
                    <option key={f} value={f}>
                      {faceLabel(f)}
                    </option>
                  ))}
                </optgroup>
                {files.length > 0 && (
                  <optgroup label={b.yourFonts}>
                    {files.map((f) => (
                      <option key={f.id} value={fontFaceId(f)}>
                        {f.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                <option value="__upload">{b.yourOwn}</option>
              </select>
              {uploading && <Spinner className="h-3.5 w-3.5 text-muted" />}
              <input
                ref={fileInput}
                type="file"
                accept=".ttf,.otf,.woff,.woff2"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void upload(f);
                  e.target.value = "";
                }}
              />
            </div>
          </section>
          {(uploading || error) && <p className={cx("text-[12px]", error ? "text-red-600" : "text-muted")}>{error ?? b.uploading}</p>}

          <section className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-3">
            <Label>{b.case}</Label>
            <div className="inline-flex w-fit rounded-full border border-line/40 bg-card-2 p-1">
              {cases.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  title={c.title}
                  aria-label={c.title}
                  aria-pressed={style.caseMode === c.id}
                  onClick={() => set({ caseMode: c.id })}
                  className={cx(
                    "min-w-11 rounded-full px-3 py-1 text-[13px] font-semibold transition",
                    style.caseMode === c.id ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink",
                  )}
                >
                  <span dir="ltr">{c.label}</span>
                </button>
              ))}
            </div>
          </section>

          <Section title={b.size}>
            <Slider label={b.size} value={style.size} min={0.3} max={2.5} step={0.01} onChange={(v) => set({ size: v }, "size")} display={`${num(style.size)}x`} />
            <Slider label={b.tall} value={style.tall} min={0.5} max={5} step={0.01} onChange={(v) => set({ tall: v }, "tall")} display={`${num(style.tall)}x`} />
            <Slider label={b.wide} value={style.wide} min={0.4} max={3} step={0.01} onChange={(v) => set({ wide: v }, "wide")} display={`${num(style.wide)}x`} />
            <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-3">
              <span className="text-[13px] text-ink-2">{b.longLines}</span>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Toggle checked={style.shrinkLongLines} onChange={(v) => set({ shrinkLongLines: v })} label={b.shrink} />
                {!overflow && <span className="text-[12px] text-muted">{b.noShrink}</span>}
              </div>
            </div>
          </Section>

          <Section title={b.spacing}>
            <Slider
              label={b.letters}
              value={style.letterSpacing}
              min={-0.2}
              max={1}
              step={0.01}
              onChange={(v) => set({ letterSpacing: v }, "letterSpacing")}
              display={`${num(style.letterSpacing)}em`}
            />
            <Slider
              label={b.lines}
              value={style.lineHeight}
              min={0.6}
              max={2.5}
              step={0.01}
              disabled={style.lines === "one"}
              onChange={(v) => set({ lineHeight: v }, "lineHeight")}
              display={num(style.lineHeight)}
            />
            {style.lines === "one" && <p className="ps-[88px] text-[12px] text-muted">{b.oneLineNote}</p>}
          </Section>

          <Section title={b.colour}>
            <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-3">
              <span className="text-[13px] text-ink-2">{b.fill}</span>
              <SwatchRow value={style.fill} options={FILLS} onChange={(c) => set({ fill: c })} m={m} />
            </div>
          </Section>

          <Section title={b.outline}>
            <Slider
              label={b.weight}
              value={style.outlineWeight}
              min={0}
              max={20}
              step={0.2}
              onChange={(v) => set({ outlineWeight: v }, "outlineWeight")}
              display={off(style.outlineWeight, num(style.outlineWeight, 1))}
            />
            <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-3">
              <span className="text-[13px] text-ink-2">{b.outlineColour}</span>
              <SwatchRow value={style.outlineColor} options={LINE_COLORS} onChange={(c) => set({ outlineColor: c, outlineWeight: style.outlineWeight || 3 })} m={m} />
            </div>
          </Section>

          <Section title={b.shadow}>
            <Slider
              label={b.distance}
              value={style.shadowDistance}
              min={0}
              max={40}
              step={0.5}
              onChange={(v) => set({ shadowDistance: v }, "shadowDistance")}
              display={off(style.shadowDistance, num(style.shadowDistance, 1))}
            />
            <Slider
              label={b.softness}
              value={style.shadowSoftness}
              min={0}
              max={1}
              step={0.005}
              onChange={(v) => set({ shadowSoftness: v }, "shadowSoftness")}
              display={num(style.shadowSoftness, 3)}
            />
            <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-3">
              <span className="text-[13px] text-ink-2">{b.shadowColour}</span>
              <SwatchRow value={style.shadowColor} options={LINE_COLORS} onChange={(c) => set({ shadowColor: c, shadowDistance: style.shadowDistance || 4 })} m={m} />
            </div>
          </Section>

          <Section title={b.effects}>
            <Slider label={b.glow} value={style.glow} min={0} max={1} step={0.01} onChange={(v) => set({ glow: v }, "glow")} display={off(style.glow, num(style.glow))} />
            <Slider label={b.blur} value={style.blur} min={0} max={1} step={0.01} onChange={(v) => set({ blur: v }, "blur")} display={off(style.blur, num(style.blur))} />
          </Section>
        </div>

        <div className="space-y-5">
          <section className="space-y-2.5">
            <Label>{b.appear}</Label>
            <div className="grid grid-cols-3 gap-2">
              {appears.map((a) => (
                <OptionTile key={a.id} active={style.appear === a.id} onClick={() => set({ appear: a.id })} icon={a.icon} label={a.label} />
              ))}
            </div>
          </section>
          <section className="space-y-2.5">
            <Label>{b.placement}</Label>
            <div className="grid grid-cols-2 gap-2">
              <OptionTile active={style.placement === "fixed"} onClick={() => set({ placement: "fixed" })} icon={ICONS.fixed} label={b.staysPut} />
              <OptionTile active={style.placement === "moving"} onClick={() => set({ placement: "moving" })} icon={ICONS.moving} label={b.eachLineMoves} />
            </div>
          </section>
          <section className="space-y-2.5">
            <Label>{b.linesTitle}</Label>
            <div className="grid grid-cols-2 gap-2">
              <OptionTile active={style.lines === "one"} onClick={() => set({ lines: "one" })} icon={ICONS.one} label={b.oneLine} />
              <OptionTile active={style.lines === "stack"} onClick={() => set({ lines: "stack" })} icon={ICONS.stack} label={b.stack} />
            </div>
          </section>
        </div>
      </div>

      {notice && (
        <p role="status" className="mt-4 text-[12px] text-ink-2">
          {notice}
        </p>
      )}

      <div className="relative mt-4 flex flex-wrap items-center gap-2 border-t border-line/50 pt-4">
        <IconButton label={b.presets} onClick={() => setPanel(panel === "presets" ? null : "presets")}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
            <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
            <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
            <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
            <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
          </svg>
        </IconButton>
        <IconButton label={b.undo} onClick={undo} disabled={!canUndo}>
          <Icon name="undo" className="rtl:-scale-x-100" />
        </IconButton>
        <IconButton label={b.redo} onClick={redo} disabled={!canRedo}>
          <Icon name="redo" className="rtl:-scale-x-100" />
        </IconButton>
        <div className="flex-1" />
        {mode === "video" && (
          <button type="button" onClick={() => setPanel(panel === "save" ? null : "save")} className={cx(pill, "border border-line/60 bg-card text-ink hover:bg-card-3")}>
            {b.saveToMyFonts}
          </button>
        )}
        {mode === "video" ? (
          <button type="button" onClick={() => onUse(style)} className={cx(pill, "bg-ink text-white hover:bg-black")}>
            {b.useInVideo}
          </button>
        ) : (
          <button type="button" onClick={() => setPanel(panel === "save" ? null : "save")} className={cx(pill, "bg-ink text-white hover:bg-black")}>
            {b.saveToMyFonts}
          </button>
        )}

        {panel && <button type="button" aria-hidden tabIndex={-1} className="fixed inset-0 z-30 cursor-default" onClick={() => setPanel(null)} />}
        {panel === "presets" && (
          <div className="absolute bottom-full start-0 z-40 mb-2 max-h-[380px] w-[min(600px,calc(100vw-48px))] overflow-y-auto rounded-[20px] border border-line/50 bg-card p-3 shadow-2xl">
            <p className="mb-2.5 px-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{b.presetsTitle}</p>
            <PresetGrid
              size="sm"
              className="grid-cols-3 sm:grid-cols-4"
              value={null}
              onChange={(c) => {
                if ("preset" in c) replace(CAPTION_PRESETS[c.preset].style);
                setPanel(null);
              }}
            />
          </div>
        )}
        {panel === "save" && (
          <form
            className="absolute bottom-full end-0 z-40 mb-2 w-[min(340px,calc(100vw-48px))] rounded-[20px] border border-line/50 bg-card p-4 shadow-2xl"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted" htmlFor="style-builder-name">
              {b.nameTitle}
            </label>
            <input
              id="style-builder-name"
              autoFocus
              maxLength={80}
              value={name}
              placeholder={b.namePlaceholder}
              onChange={(e) => setName(e.target.value)}
              className="mt-2 h-10 w-full rounded-full border border-line/60 bg-card-2 px-4 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink"
            />
            <div className="mt-3 flex justify-end">
              <button type="submit" disabled={saving} className={cx(pill, "bg-ink text-white hover:bg-black")}>
                {saving && <Spinner className="h-3 w-3" />}
                {b.save}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

// Per-video lyric colour: "A" keeps the style's own colour.
export function LyricColorSwatches({ value, onChange, className }: { value: string | null; onChange: (c: string | null) => void; className?: string }) {
  const m = useMessages("fonts");
  const known = value === null || LYRIC_COLORS.some((o) => o.c.toLowerCase() === value.toLowerCase());
  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          title={m.colors.auto}
          aria-label={m.colors.auto}
          aria-pressed={value === null}
          onClick={() => onChange(null)}
          className={cx(
            "grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line/60 bg-card-2 text-[12px] font-semibold text-ink transition",
            value === null ? "ring-2 ring-ink ring-offset-2 ring-offset-card" : "hover:scale-110",
          )}
        >
          A
        </button>
        {LYRIC_COLORS.map((o) => (
          <Swatch key={o.c} color={o.c} label={m.colors[o.n]} selected={!!value && o.c.toLowerCase() === value.toLowerCase()} onClick={() => onChange(o.c)} />
        ))}
        <CustomColor value={value ?? "#ffffff"} onChange={onChange} label={m.colors.custom} selected={!known} />
      </div>
      <p className="mt-2 text-[12px] text-muted">{m.colors.caption}</p>
    </div>
  );
}
