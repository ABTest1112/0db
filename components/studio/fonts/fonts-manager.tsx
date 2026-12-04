"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { StudioEnv } from "@/lib/studio/env";
import { api, uploadToBlob } from "@/lib/studio/repo";
import { fontRegistry, type CustomFontRecord } from "@/lib/studio/fonts/registry";
import { glyphCount } from "@/lib/studio/fonts/glyph";
import { fitCanvas } from "../hooks";
import { Button, Card, Eyebrow, Icon, Notice, Spinner } from "../ui";
import { GlyphDesigner, type EditableFont } from "./glyph-designer";

const FONT_TYPES: Record<string, string> = { ttf: "font/ttf", otf: "font/otf", woff: "font/woff", woff2: "font/woff2" };

export function FontsManager({ env }: { env: StudioEnv }) {
  const [fonts, setFonts] = useState<CustomFontRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<{ kind: "list" } | { kind: "design"; font?: EditableFont }>({ kind: "list" });
  const [uploading, setUploading] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    try {
      const d = await api<{ fonts: CustomFontRecord[] }>("/api/fonts");
      fontRegistry.registerCustom(d.fonts);
      await fontRegistry.ensure(d.fonts.map((f) => `custom:${f.id}`));
      setFonts(d.fonts);
    } catch (e) {
      setFonts([]);
      setError(e instanceof Error ? e.message : "Couldn't load your fonts.");
    }
  }, []);

  useEffect(() => {
    let alive = true;
    if (env.features.db) {
      api<{ fonts: CustomFontRecord[] }>("/api/fonts")
        .then(async (d) => {
          fontRegistry.registerCustom(d.fonts);
          await fontRegistry.ensure(d.fonts.map((f) => `custom:${f.id}`));
          if (alive) setFonts(d.fonts);
        })
        .catch((e) => {
          if (!alive) return;
          setFonts([]);
          setError(e instanceof Error ? e.message : "Couldn't load your fonts.");
        });
    }
    return () => {
      alive = false;
    };
  }, [env.features.db]);

  const uploadFont = async (file: File) => {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const type = FONT_TYPES[ext];
    if (!type) return setError("Use a .ttf, .otf, .woff or .woff2 file.");
    if (file.size > 10 * 1024 * 1024) return setError("Font files must be under 10 MB.");
    setError(null);
    setUploading(file.name);
    try {
      // Check that the browser can actually use it before uploading.
      const face = new FontFace("0db-probe", await file.arrayBuffer());
      await face.load();
      if (!env.user) throw new Error("Sign in to upload fonts.");
      const blob = await uploadToBlob("fonts", env.user.id, new File([file], file.name, { type }), file.name);
      await api("/api/fonts", {
        method: "POST",
        json: { name: file.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 80) || "Uploaded font", fileUrl: blob.url },
      });
      await refresh();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "That font file couldn't be read.");
    }
    setUploading(null);
  };

  const remove = async (f: CustomFontRecord) => {
    if (!confirm(`Delete “${f.name}”? Videos using it will fall back to Inter.`)) return;
    try {
      await api(`/api/fonts/${f.id}`, { method: "DELETE" });
      setFonts((list) => list?.filter((x) => x.id !== f.id) ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't delete the font.");
    }
  };

  if (!env.features.db) {
    return (
      <Wrap>
        <Notice>Custom fonts are saved to your account, which needs the database configured (DATABASE_URL).</Notice>
      </Wrap>
    );
  }

  if (mode.kind === "design") {
    return (
      <Wrap wide>
        <GlyphDesigner
          initial={mode.font}
          onCancel={() => setMode({ kind: "list" })}
          onSaved={() => {
            setMode({ kind: "list" });
            void fontRegistry.loadUserFonts(true);
            void refresh();
          }}
        />
      </Wrap>
    );
  }

  return (
    <Wrap>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Eyebrow>Fonts you make yourself</Eyebrow>
          <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em] text-ink">Your caption fonts</h1>
          <p className="mt-2 max-w-xl text-sm text-muted">
            Make a caption font of your own on a computer, then use it on any video or batch. Draw every letter by hand, or upload a font file.
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => fileInput.current?.click()} disabled={!env.features.blob || !!uploading} title={env.features.blob ? undefined : "File storage isn't configured"}>
            {uploading ? <Spinner className="h-3 w-3" /> : <Icon name="upload" />} Upload font
          </Button>
          <Button variant="primary" onClick={() => setMode({ kind: "design" })}>
            <Icon name="plus" /> New font
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".ttf,.otf,.woff,.woff2"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void uploadFont(f);
              e.target.value = "";
            }}
          />
        </div>
      </div>
      <Notice className="mb-6 md:hidden">The font designer is made for a computer — open this page on a laptop or desktop to draw glyphs.</Notice>
      {!env.features.blob && <Notice className="mb-6">Uploading font files needs file storage (BLOB_READ_WRITE_TOKEN). Drawing fonts works without it.</Notice>}
      {error && (
        <Notice tone="error" className="mb-6">
          {error}
        </Notice>
      )}
      {fonts === null ? (
        <div className="flex justify-center py-16">
          <Spinner className="h-5 w-5" />
        </div>
      ) : fonts.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {fonts.map((f) => (
            <Card key={f.id} className="overflow-hidden">
              <FontSample id={`custom:${f.id}`} />
              <div className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink">{f.name}</p>
                  <p className="text-xs text-muted">{f.glyphs ? `Drawn · ${glyphCount(f.glyphs)} glyphs` : "Uploaded file"}</p>
                </div>
                <div className="flex gap-1">
                  {f.glyphs && (
                    <Button size="sm" variant="ghost" onClick={() => setMode({ kind: "design", font: { id: f.id, name: f.name, glyphs: f.glyphs } })} aria-label="Edit">
                      <Icon name="edit" />
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => remove(f)} aria-label="Delete">
                    <Icon name="trash" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="flex flex-col items-center px-6 py-16 text-center">
          <p className="text-lg font-semibold text-ink">No fonts yet</p>
          <p className="mt-1 max-w-sm text-sm text-muted">Draw your handwriting letter by letter — it becomes a caption font across every batch.</p>
          <Button variant="primary" className="mt-5" onClick={() => setMode({ kind: "design" })}>
            Start drawing
          </Button>
        </Card>
      )}
    </Wrap>
  );
}

function Wrap({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return <div className={`mx-auto w-full ${wide ? "max-w-7xl" : "max-w-5xl"} px-4 py-10 sm:px-6`}>{children}</div>;
}

function FontSample({ id }: { id: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let alive = true;
    void fontRegistry.ensure([id]).then(() => {
      const c = ref.current;
      if (!alive || !c) return;
      const ctx = c.getContext("2d")!;
      const { w, h } = fitCanvas(c, 900);
      ctx.fillStyle = "#191a1e";
      ctx.fillRect(0, 0, w, h);
      const font = fontRegistry.get(id);
      const text = "Make music.";
      let size = h * 0.42;
      const tw = font.measure(ctx, text, size);
      if (tw > w * 0.86) size *= (w * 0.86) / tw;
      ctx.fillStyle = "#fff";
      font.fill(ctx, text, (w - font.measure(ctx, text, size)) / 2, h / 2 + size * 0.32, size);
    });
    return () => {
      alive = false;
    };
  }, [id]);
  return <canvas ref={ref} className="block h-32 w-full" />;
}
