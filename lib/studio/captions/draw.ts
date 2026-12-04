// STUB owned by the captions agent — replace with the real renderer. Signatures are the shared contract.
import type { VideoSpec } from "@/lib/studio/types";

export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type Rect = { x: number; y: number; w: number; h: number };
// W×H = full 9:16 output frame; content = where the footage sits (format letterbox).
export type FrameBox = { W: number; H: number; content: Rect };

export function drawCaptions(_ctx: Ctx2D, _spec: VideoSpec, _t: number, _frame: FrameBox): void {}

export function drawHook(_ctx: Ctx2D, _spec: VideoSpec, _frame: FrameBox): void {}

export async function ensureSpecFonts(_spec: VideoSpec): Promise<void> {}

export function isRtlText(s: string): boolean {
  return /[\u0590-\u05FF\u0600-\u06FF]/.test(s);
}
