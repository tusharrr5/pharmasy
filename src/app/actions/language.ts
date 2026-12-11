"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isLocale, LOCALE_COOKIE } from "@/lib/i18n";
import { safeRedirectPath } from "@/lib/utils";

export async function setLanguage(formData: FormData) {
  const lang = formData.get("lang");
  const next = safeRedirectPath(formData.get("next"), "/");
  if (isLocale(lang)) {
    const store = await cookies();
    store.set(LOCALE_COOKIE, lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
  }
  redirect(next);
}
