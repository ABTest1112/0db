"use client";
// "My fonts" for the batch, editor and fonts page: saved caption styles and uploaded font files.
// Signed in → /api/fonts; guests (or no database) → this browser.
import type { CaptionStyleDef, FontFace as FaceId } from "@/lib/studio/types";
import { api, ApiError, uploadToBlob } from "@/lib/studio/repo";
import { registerCustomFaces } from "./faces";
import { deleteLocalFile, listLocalFiles, putLocalFile, readLocalStyles, writeLocalStyles } from "./local";

export type MyFont = { id: string; name: string; style?: CaptionStyleDef; fileUrl?: string; local?: boolean; createdAt?: string };

type ServerFont = { id: string; name: string; fileUrl: string | null; style: CaptionStyleDef | null; createdAt: string };

export class FontError extends Error {
  constructor(public code: "type" | "size" | "invalid" | "upload" | "save") {
    super(code);
  }
}

export const FONT_FILE_TYPES: Record<string, string> = { ttf: "font/ttf", otf: "font/otf", woff: "font/woff", woff2: "font/woff2" };
export const MAX_FONT_BYTES = 10 * 1024 * 1024;

const isGuestError = (e: unknown) => e instanceof ApiError && (e.status === 401 || e.status === 503 || e.notConfigured);
const isLocalId = (id: string) => id.startsWith("local-");
const newLocalId = () => `local-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

let userIdPromise: Promise<string | null> | null = null;

async function serverList(): Promise<{ fonts: MyFont[]; userId: string } | null> {
  try {
    const d = await api<{ fonts: ServerFont[]; userId: string }>("/api/fonts");
    userIdPromise = Promise.resolve(d.userId);
    return {
      userId: d.userId,
      fonts: d.fonts.map((f) => ({ id: f.id, name: f.name, style: f.style ?? undefined, fileUrl: f.fileUrl ?? undefined, createdAt: f.createdAt })),
    };
  } catch (e) {
    if (isGuestError(e)) {
      userIdPromise = Promise.resolve(null);
      return null;
    }
    throw e;
  }
}

function accountUserId(): Promise<string | null> {
  userIdPromise ??= serverList().then((r) => r?.userId ?? null, () => null);
  return userIdPromise;
}

const objectUrls = new Map<string, string>();

async function localFonts(): Promise<MyFont[]> {
  const files = await listLocalFiles();
  const fileFonts: MyFont[] = files.map((f) => {
    let url = objectUrls.get(f.id);
    if (!url) {
      url = URL.createObjectURL(f.blob);
      objectUrls.set(f.id, url);
    }
    return { id: f.id, name: f.name, fileUrl: url, local: true, createdAt: f.createdAt };
  });
  const styles: MyFont[] = readLocalStyles().map((s) => ({ id: s.id, name: s.name, style: s.style, local: true, createdAt: s.createdAt }));
  return [...styles, ...fileFonts];
}

function register(list: MyFont[]) {
  registerCustomFaces(list.filter((f) => f.fileUrl).map((f) => ({ id: f.id, name: f.name, url: f.fileUrl! })));
}

// Saved styles and uploaded files, newest first. Fonts saved in this browser are included (marked `local`).
export async function listMyFonts(): Promise<MyFont[]> {
  const [server, local] = await Promise.all([serverList().catch(() => null), localFonts().catch(() => [] as MyFont[])]);
  const list = [...(server?.fonts ?? []), ...local].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  register(list);
  return list;
}

export const fontFaceId = (font: { id: string }): FaceId => `custom:${font.id}`;

export async function saveMyFont(name: string, style: CaptionStyleDef): Promise<MyFont> {
  const clean = name.trim().slice(0, 80) || "My font";
  try {
    const d = await api<{ font: ServerFont }>("/api/fonts", { method: "POST", json: { name: clean, style } });
    return { id: d.font.id, name: d.font.name, style: d.font.style ?? style, createdAt: d.font.createdAt };
  } catch (e) {
    if (!isGuestError(e)) throw e;
  }
  const font = { id: newLocalId(), name: clean, style, createdAt: new Date().toISOString() };
  writeLocalStyles([font, ...readLocalStyles()]);
  return { ...font, local: true };
}

export async function updateMyFont(id: string, patch: { name?: string; style?: CaptionStyleDef }): Promise<void> {
  const name = patch.name?.trim().slice(0, 80);
  if (isLocalId(id)) {
    writeLocalStyles(readLocalStyles().map((f) => (f.id === id ? { ...f, ...(name ? { name } : {}), ...(patch.style ? { style: patch.style } : {}) } : f)));
    if (name) {
      const files = await listLocalFiles();
      const file = files.find((f) => f.id === id);
      if (file) await putLocalFile({ ...file, name });
    }
    return;
  }
  await api(`/api/fonts/${encodeURIComponent(id)}`, { method: "PATCH", json: { ...(name ? { name } : {}), ...(patch.style ? { style: patch.style } : {}) } });
}

export async function deleteMyFont(id: string): Promise<void> {
  if (isLocalId(id)) {
    writeLocalStyles(readLocalStyles().filter((f) => f.id !== id));
    await deleteLocalFile(id).catch(() => undefined);
    const url = objectUrls.get(id);
    if (url) URL.revokeObjectURL(url);
    objectUrls.delete(id);
    return;
  }
  await api(`/api/fonts/${encodeURIComponent(id)}`, { method: "DELETE" });
}

// Upload a .ttf/.otf/.woff/.woff2 file: to the account when signed in, otherwise kept in this browser.
export async function uploadFontFile(file: File): Promise<MyFont> {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const type = FONT_FILE_TYPES[ext];
  if (!type) throw new FontError("type");
  if (file.size > MAX_FONT_BYTES) throw new FontError("size");
  try {
    const probe = new FontFace("0db-font-probe", await file.arrayBuffer());
    await probe.load();
  } catch {
    throw new FontError("invalid");
  }
  const name = file.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 80) || "Font";
  const userId = await accountUserId();
  let font: MyFont;
  if (userId) {
    try {
      const blob = await uploadToBlob("fonts", userId, new File([file], file.name, { type }), file.name);
      const d = await api<{ font: ServerFont }>("/api/fonts", { method: "POST", json: { name, fileUrl: blob.url } });
      font = { id: d.font.id, name: d.font.name, fileUrl: d.font.fileUrl ?? blob.url, createdAt: d.font.createdAt };
    } catch {
      throw new FontError("upload");
    }
  } else {
    const rec = { id: newLocalId(), name, blob: new Blob([file], { type }), createdAt: new Date().toISOString() };
    await putLocalFile(rec).catch(() => {
      throw new FontError("save");
    });
    const url = URL.createObjectURL(rec.blob);
    objectUrls.set(rec.id, url);
    font = { id: rec.id, name, fileUrl: url, local: true, createdAt: rec.createdAt };
  }
  register([font]);
  return font;
}
