"use client";

import { BUILTIN_FONTS, getBuiltinFont } from "./builtin";
import { GlyphFont, type FallbackText } from "./glyph";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface CaptionFont {
  id: string;
  label: string;
  measure(ctx: Ctx, text: string, size: number): number;
  fill(ctx: Ctx, text: string, x: number, y: number, size: number): void;
  stroke(ctx: Ctx, text: string, x: number, y: number, size: number): void;
}

export type CustomFontRecord = {
  id: string;
  name: string;
  fileUrl: string | null;
  glyphs: Record<string, string> | null;
};

class CssFont implements CaptionFont {
  constructor(
    public id: string,
    public label: string,
    private family: string,
    private weight: number,
  ) {}
  private set(ctx: Ctx, size: number) {
    ctx.font = `${this.weight} ${size.toFixed(1)}px ${this.family}`;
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

class HandmadeFont implements CaptionFont {
  private g: GlyphFont;
  constructor(
    public id: string,
    public label: string,
    glyphs: Record<string, string>,
    fallback: FallbackText,
  ) {
    this.g = new GlyphFont(glyphs, fallback);
  }
  measure(ctx: Ctx, text: string, size: number) {
    return this.g.measure(ctx, text, size);
  }
  fill(ctx: Ctx, text: string, x: number, y: number, size: number) {
    this.g.fill(ctx, text, x, y, size);
  }
  stroke(ctx: Ctx, text: string, x: number, y: number, size: number) {
    this.g.stroke(ctx, text, x, y, size);
  }
}

const fallbackFont = (() => {
  const f = BUILTIN_FONTS[0];
  return new CssFont(f.id, f.label, f.family, f.weight);
})();

class FontRegistry {
  private fonts = new Map<string, CaptionFont>();
  private custom = new Map<string, CustomFontRecord>();
  private loaded = new Set<string>();
  private userFontsPromise: Promise<CustomFontRecord[]> | null = null;

  constructor() {
    for (const f of BUILTIN_FONTS) this.fonts.set(f.id, new CssFont(f.id, f.label, f.family, f.weight));
  }

  registerCustom(records: CustomFontRecord[]) {
    for (const r of records) {
      const id = `custom:${r.id}`;
      this.custom.set(id, r);
      this.loaded.delete(id);
      if (r.glyphs) this.fonts.set(id, new HandmadeFont(id, r.name, r.glyphs, fallbackFont));
      else if (r.fileUrl) this.fonts.set(id, new CssFont(id, r.name, `"0db-${r.id}"`, 400));
    }
  }

  customFonts(): CustomFontRecord[] {
    return [...this.custom.values()];
  }

  get(id: string): CaptionFont {
    return this.fonts.get(id) ?? fallbackFont;
  }

  // Fetch the signed-in user's fonts once; silently empty for guests or when the DB isn't configured.
  loadUserFonts(force = false): Promise<CustomFontRecord[]> {
    if (!this.userFontsPromise || force) {
      this.userFontsPromise = fetch("/api/fonts", { credentials: "same-origin" })
        .then(async (r) => (r.ok ? ((await r.json()) as { fonts: CustomFontRecord[] }).fonts : []))
        .catch(() => [] as CustomFontRecord[])
        .then((fonts) => {
          this.registerCustom(fonts);
          return fonts;
        });
    }
    return this.userFontsPromise;
  }

  async ensure(ids: string[]): Promise<void> {
    if (typeof document === "undefined") return;
    await Promise.all(
      ids.map(async (id) => {
        if (this.loaded.has(id)) return;
        try {
          if (id.startsWith("custom:")) {
            if (!this.custom.has(id)) await this.loadUserFonts();
            const rec = this.custom.get(id);
            if (rec?.fileUrl && !rec.glyphs) {
              const face = new FontFace(`0db-${rec.id}`, `url(${JSON.stringify(rec.fileUrl)})`);
              await face.load();
              document.fonts.add(face);
            }
          } else {
            const f = getBuiltinFont(id);
            await document.fonts.load(`${f.weight} 48px ${f.family}`, "Aa");
          }
          this.loaded.add(id);
        } catch {
          // Fall back silently: the caption still renders with the default font.
          this.loaded.add(id);
        }
      }),
    );
  }
}

export const fontRegistry = new FontRegistry();
