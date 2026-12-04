import "server-only";
import { lang } from "next/root-params";
import { defaultLocale, hasLocale, type Locale } from "./config";
import { dictionaryFor, type Dictionary, type Namespace } from "./messages";

export async function getLocale(): Promise<Locale> {
  const l = await lang();
  return hasLocale(l) ? l : defaultLocale;
}

// Server Components: `const m = await getMessages("marketing")`, then `m.hero.title`.
export async function getMessages<N extends Namespace>(ns: N): Promise<Dictionary[N]> {
  return dictionaryFor(await getLocale())[ns];
}

export async function getDictionary(): Promise<Dictionary> {
  return dictionaryFor(await getLocale());
}
