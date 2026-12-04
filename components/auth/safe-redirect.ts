// Only same-origin relative paths are allowed, to prevent open redirects (e.g. "//evil.com", "/\evil.com").
export function safeRedirect(value: string | null | undefined, fallback = "/studio"): string {
  if (!value || value.length > 2048) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  return value;
}
