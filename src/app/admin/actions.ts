"use server";

import { redirect } from "next/navigation";
import { getAdminContext } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { serverSupabase } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/validation/common";
import { loginSchema } from "@/lib/validation/schemas";

export async function login(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getDictionary();
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { ok: false, message: t.admin.login.invalid, at: Date.now() };
  const email = parsed.data.email.toLowerCase();
  const ip = await clientIp();
  const [ipOk, emailOk] = await Promise.all([rateLimit("login", `ip:${ip}`), rateLimit("login", `email:${email}`)]);
  if (!ipOk || !emailOk) return { ok: false, message: t.admin.login.rateLimited, at: Date.now() };

  const supabase = await serverSupabase();
  const { error } = await supabase.auth.signInWithPassword({ email, password: parsed.data.password });
  if (error) return { ok: false, message: t.admin.login.invalid, at: Date.now() };

  const ctx = await getAdminContext();
  if (!ctx.ok) {
    await supabase.auth.signOut({ scope: "local" });
    return { ok: false, message: t.admin.login.forbidden, at: Date.now() };
  }
  redirect("/admin");
}

export async function logout() {
  const supabase = await serverSupabase();
  // End this browser's session only; other devices stay signed in.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/admin/login?loggedOut=1");
}
