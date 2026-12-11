import "server-only";
import { cookies } from "next/headers";
import { en, type Dictionary } from "./en";
import { hi } from "./hi";

export type Locale = "en" | "hi";
export const LOCALE_COOKIE = "lang";
export const dictionaries: Record<Locale, Dictionary> = { en, hi };

export function isLocale(v: unknown): v is Locale {
  return v === "en" || v === "hi";
}

/** Locale from the visitor's cookie, otherwise the pharmacy's default, otherwise English. */
export async function getLocale(fallback: Locale = "en"): Promise<Locale> {
  const store = await cookies();
  const v = store.get(LOCALE_COOKIE)?.value;
  return isLocale(v) ? v : fallback;
}

export async function getDictionary(fallback: Locale = "en"): Promise<{ locale: Locale; t: Dictionary }> {
  const locale = await getLocale(fallback);
  return { locale, t: dictionaries[locale] };
}
