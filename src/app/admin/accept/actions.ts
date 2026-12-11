"use server";

import { redirect } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { serverSupabase } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/validation/common";

/**
 * Exchange a one-time invitation / recovery token for a session. Done on POST
 * (button press) rather than on page load so that email link scanners that
 * prefetch URLs cannot consume the token.
 */
export async function acceptInvite(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { t } = await getDictionary();
  if (!(await rateLimit("login", `ip:${await clientIp()}`))) return { ok: false, message: t.admin.login.rateLimited, at: Date.now() };
  const token_hash = String(fd.get("token_hash") ?? "");
  const type = fd.get("type") === "recovery" ? "recovery" : "invite";
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(token_hash)) return { ok: false, message: t.admin.account.acceptInvalid, at: Date.now() };
  const supabase = await serverSupabase();
  const { error } = await supabase.auth.verifyOtp({ token_hash, type });
  if (error) return { ok: false, message: t.admin.account.acceptInvalid, at: Date.now() };
  redirect("/admin/account?welcome=1");
}
