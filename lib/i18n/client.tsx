"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { dirOf, LOCALE_COOKIE, type Locale } from "./config";
import { dictionaryFor, type Dictionary, type Namespace } from "./messages";

const I18nContext = createContext<{ locale: Locale; dict: Dictionary } | null>(null);

export function I18nProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  const value = useMemo(() => ({ locale, dict: dictionaryFor(locale) }), [locale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useMessages must be used inside <I18nProvider>");
  return ctx;
}

// Client Components: `const m = useMessages("batch")`, then `m.toolbar.regenerate`.
export function useMessages<N extends Namespace>(ns: N): Dictionary[N] {
  return useI18n().dict[ns];
}

export function useLocale(): Locale {
  return useI18n().locale;
}

export function useDir(): "rtl" | "ltr" {
  return dirOf(useI18n().locale);
}

// URLs stay unprefixed; the proxy picks the locale from this cookie.
export function switchLocale(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
  window.location.reload();
}
