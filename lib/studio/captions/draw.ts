// Caption + hook renderer used by the preview player AND the exporter (same main thread, any 2D context).
import type { CaptionStyleDef, FontFace as FaceId, VideoSpec } from "@/lib/studio/types";
import { CAPTION_PRESETS, resolveCaption } from "./presets";
import { drawScene, revealFromAppear } from "./scene";
import { isRtlText, paragraphRtl } from "./text";
import { roundRectPath, type Ctx2D } from "./canvas";
import { HOOK_FACE, loadFace, requestFace, resolveFont } from "@/lib/studio/fonts/faces";

export type { Ctx2D } from "./canvas";
export type Rect = { x: number; y: number; w: number; h: number };
// W×H = full 9:16 output frame; content = where the footage sits (format letterbox).
export type FrameBox = { W: number; H: number; content: Rect };

export { isRtlText } from "./text";
export { ensureFaces } from "@/lib/studio/fonts/faces";
export { revealFromAppear, drawStyleSample, lineOverflows } from "./scene";

// The style as this video shows it: per-video colour, case and size overrides applied.
export function effectiveStyle(spec: VideoSpec): CaptionStyleDef {
  const base = resolveCaption(spec.caption);
  return {
    ...base,
    fill: spec.lyricColor ?? base.fill,
    caseMode: spec.caseOverride ?? base.caseMode,
    size: base.size * (spec.textSize > 0 ? spec.textSize : 1),
  };
}

// TikTok UI keeps the top bar, the caption/buttons at the bottom and the right rail; captions stay clear of them.
function safeArea(W: number, H: number) {
  return { top: H * 0.1, bottom: H * 0.8, left: W * 0.06, right: W * 0.94 };
}

export function drawCaptions(ctx: Ctx2D, spec: VideoSpec, t: number, frame: FrameBox): void {
  if (!spec.lyricsOn || !spec.lyrics?.length) return;
  const { W, H } = frame;
  const style = effectiveStyle(spec);
  const preset = "preset" in spec.caption ? CAPTION_PRESETS[spec.caption.preset] : undefined;
  const pos = preset?.position != null && spec.textPosition === 0.5 ? preset.position : (spec.textPosition ?? 0.5);
  ctx.save();
  drawScene(ctx, {
    style,
    lines: spec.lyrics,
    t,
    reveal: spec.reveal ?? revealFromAppear(style.appear),
    W,
    H,
    unit: W * 0.075,
    k: W / 1080,
    maxWidth: W * 0.88,
    centerY: pos * H,
    safe: safeArea(W, H),
    beats: spec.beats,
    seed: spec.seed,
  });
  ctx.restore();
}

function wrapWords(ctx: Ctx2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const rows: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && ctx.measureText(next).width > maxW) {
      rows.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) rows.push(cur);
  return rows;
}

// Hook = the line at the top. Portrait: TikTok text box (white rounded box, bold black type).
// Letterboxed formats: bold white type centred in the black band above the footage.
export function drawHook(ctx: Ctx2D, spec: VideoSpec, frame: FrameBox): void {
  const text = spec.hook?.text?.trim().slice(0, 80);
  if (!text) return;
  const { W, H, content } = frame;
  const k = W / 1080;
  const heb = isRtlText(text);
  const rtl = paragraphRtl(text);
  const font = resolveFont(HOOK_FACE, 700, heb);
  requestFace(HOOK_FACE, 700, false, heb);
  if (heb && /[A-Za-z0-9]/.test(text)) requestFace(HOOK_FACE, 700, false, false);

  const band = content.y;
  const boxed = spec.format === "portrait" || band < H * 0.08;

  ctx.save();
  ctx.direction = rtl ? "rtl" : "ltr";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.globalAlpha = 1;
  ctx.filter = "none";

  if (boxed) {
    const size = 44 * k;
    ctx.font = `${font.weight} ${size}px ${font.stack}`;
    const rows = wrapWords(ctx, text, W * 0.74);
    const rowH = size * 1.34;
    const padX = size * 0.45;
    const blockH = rowH * rows.length;
    const cy = clamp((spec.hook?.y ?? 0.17) * H, H * 0.08 + blockH / 2, H * 0.92 - blockH / 2);
    const top = cy - blockH / 2;
    ctx.fillStyle = "#ffffff";
    rows.forEach((row, i) => {
      const w = ctx.measureText(row).width + padX * 2;
      roundRectPath(ctx, W / 2 - w / 2, top + i * rowH - 0.5, w, rowH + 1, size * 0.32);
      ctx.fill();
    });
    ctx.fillStyle = "#000000";
    rows.forEach((row, i) => ctx.fillText(row, W / 2, top + i * rowH + rowH / 2 + size * 0.03));
  } else {
    let size = Math.min(54 * k, band * 0.3);
    let rows: string[] = [];
    for (let g = 0; g < 8; g++) {
      ctx.font = `800 ${size}px ${font.stack}`;
      rows = wrapWords(ctx, text, W * 0.86);
      if (rows.length * size * 1.2 <= band * 0.84) break;
      size *= 0.88;
    }
    const rowH = size * 1.2;
    const blockH = rowH * rows.length;
    const cy = spec.hook?.y != null ? clamp(spec.hook.y * H, blockH / 2, H - blockH / 2) : band / 2;
    ctx.fillStyle = "#ffffff";
    rows.forEach((row, i) => ctx.fillText(row, W / 2, cy - blockH / 2 + rowH * (i + 0.5)));
  }
  ctx.restore();
}

const clamp = (x: number, a: number, b: number) => (a > b ? (a + b) / 2 : Math.max(a, Math.min(b, x)));

// Load every face this video needs (style face, its Hebrew counterpart, the hook face) before exporting.
export async function ensureSpecFonts(spec: VideoSpec): Promise<void> {
  const style = effectiveStyle(spec);
  const jobs: Promise<void>[] = [];
  const texts = spec.lyricsOn ? spec.lyrics.map((l) => l.text) : [];
  if (texts.length) {
    const heb = texts.some(isRtlText);
    const latin = !heb || texts.some((s) => /[A-Za-z0-9]/.test(s));
    const face = style.face as FaceId;
    if (latin) jobs.push(loadFace(face, { weight: style.weight, italic: style.italic }));
    if (heb) jobs.push(loadFace(face, { weight: style.weight, hebrew: true }));
  }
  const hook = spec.hook?.text?.trim();
  if (hook) {
    if (isRtlText(hook)) jobs.push(loadFace(HOOK_FACE, { weight: 700, hebrew: true }));
    if (!isRtlText(hook) || /[A-Za-z0-9]/.test(hook)) jobs.push(loadFace(HOOK_FACE, { weight: 700 }));
  }
  await Promise.all(jobs);
}
