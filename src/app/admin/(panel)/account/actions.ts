"use server";

import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import type { ActionState } from "@/lib/validation/common";

const passwordRule = z
  .string()
  .min(12)
  .max(200)
  .refine((p) => /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p));

export async function changePassword(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin();
  const { t } = await getDictionary();
  const A = t.admin.account;
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("password_confirm") ?? "");
  if (!passwordRule.safeParse(password).success) return { ok: false, message: A.weak, fieldErrors: { password: A.weak }, at: Date.now() };
  if (password !== confirm) return { ok: false, message: A.mismatch, fieldErrors: { password_confirm: A.mismatch }, at: Date.now() };
  const { error } = await ctx.supabase.auth.updateUser({ password });
  if (error) return { ok: false, message: error.code === "same_password" ? A.weak : t.common.error, at: Date.now() };
  return { ok: true, message: A.saved, at: Date.now() };
}
