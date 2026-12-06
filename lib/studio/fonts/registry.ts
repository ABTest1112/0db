"use client";
// Deprecated v1 font registry, kept only so older callers still compile. New code uses
// lib/studio/fonts/faces.ts (faces + loading) and lib/studio/captions/draw.ts (rendering).
import type { FontFace as FaceId } from "@/lib/studio/types";
import { BUILTIN_FONTS, getBuiltinFont } from "./builtin";
import { loadFace, registerCustomFaces, resolveFont } from "./faces";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface CaptionFont {
  id: string;
  label: string;
  measure(ctx: Ctx, text: string, size: number): number;
  fill(ctx: Ctx, text: string, x: number, y: number, size: number): void;
  stroke(ctx: Ctx, text: string, x: number, y: number, size: number): void;
}

export type CustomFontRecord = { id: string; name: string; fileUrl: string | null; glyphs?: Record<string, string> | null };

class CssFont implements CaptionFont {
  constructor(
    public id: string,
    public label: string,
    private family: () => string,
    private weight: number,
  ) {}
  private set(ctx: Ctx, size: number) {
    ctx.font = `${this.weight} ${size.toFixed(1)}px ${this.family()}`;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
  }
  measure(ctx: Ctx, text: string, size: number) {
    this.set(ctx, size);
    return ctx.measureText(text).width;
  }
  fill(ctx: Ctx, text: string, x: number, y: number, size: number) {
    this.set(ctx, size);
    ctx.fillText(text, x, y);
  }
  stroke(ctx: Ctx, text: string, x: number, y: number, size: number) {
    this.set(ctx, size);
    ctx.strokeText(text, x, y);
  }
}

class FontRegistry {
  private fonts = new Map<string, CaptionFont>();
  private custom = new Map<string, CustomFontRecord>();
  private userFonts: Promise<CustomFontRecord[]> | null = null;

  constructor() {
    for (const f of BUILTIN_FONTS) this.fonts.set(f.id, new CssFont(f.id, f.label, () => f.family, f.weight));
  }

  registerCustom(records: CustomFontRecord[]) {
    const files = records.filter((r) => r.fileUrl);
    registerCustomFaces(files.map((r) => ({ id: r.id, name: r.name, url: r.fileUrl! })));
    for (const r of files) {
      const id = `custom:${r.id}` as FaceId;
      this.custom.set(id, r);
      this.fonts.set(id, new CssFont(id, r.name, () => resolveFont(id, 400, false).stack, 400));
    }
  }

  customFonts(): CustomFontRecord[] {
    return [...this.custom.values()];
  }

  get(id: string): CaptionFont {
    return this.fonts.get(id) ?? this.fonts.get(getBuiltinFont(id).id)!;
  }

  loadUserFonts(force = false): Promise<CustomFontRecord[]> {
    if (!this.userFonts || force) {
      this.userFonts = import("./client")
        .then((m) => m.listMyFonts())
        .then((list) => list.filter((f) => f.fileUrl).map((f) => ({ id: f.id, name: f.name, fileUrl: f.fileUrl ?? null })))
        .catch(() => [] as CustomFontRecord[])
        .then((list) => {
          this.registerCustom(list);
          return list;
        });
    }
    return this.userFonts;
  }

  async ensure(ids: string[]): Promise<void> {
    await Promise.all(ids.filter((id) => id.startsWith("custom:")).map((id) => loadFace(id as FaceId)));
  }
}

export const fontRegistry = new FontRegistry();
