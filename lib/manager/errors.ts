// Client-safe error codes for Manager. Server responses and stored post errors carry "@code[:arg]" tokens,
// so the UI can show them in the viewer's language; legacy plain-text errors are shown as-is.
import { fmt } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/messages";

export type ManagerErrors = Dictionary["manager"]["errors"];
export type ManagerErrorCode = keyof ManagerErrors;

export function errorToken(code: ManagerErrorCode, arg?: string | number): string {
  return arg === undefined || arg === "" ? `@${code}` : `@${code}:${arg}`;
}

export function parseErrorToken(raw: string): { code: string; arg: string } | null {
  if (!raw.startsWith("@")) return null;
  const [code, ...rest] = raw.slice(1).split(":");
  return { code, arg: rest.join(":") };
}

export function localizeError(raw: string, errors: ManagerErrors): string {
  const t = parseErrorToken(raw);
  if (!t) return raw;
  const tpl = (errors as Record<string, string>)[t.code];
  return tpl ? fmt(tpl, { arg: t.arg }) : errors.generic;
}
