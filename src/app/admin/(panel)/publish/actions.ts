"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { friendlyDbError } from "@/lib/db-errors";
import { getDictionary } from "@/lib/i18n";
import { expirePublicCache } from "@/lib/revalidate";
import { type ActionState, checkbox, fieldErrorsFrom, uuid } from "@/lib/validation/common";
import { confirmationSchema } from "@/lib/validation/schemas";

export async function publishStock(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin(["owner", "manager"]);
  const { t } = await getDictionary();
  const parsed = confirmationSchema.safeParse({ confirmation: fd.get("confirmation"), confirmed: fd.get("confirmed") ?? "", notes: fd.get("notes") ?? "" });
  if (!parsed.success) return { ok: false, message: t.admin.common.confirmRequired, fieldErrors: fieldErrorsFrom(parsed.error), at: Date.now() };
  const { error } = await ctx.supabase.rpc("publish_inventory", {
    p_pharmacy_id: ctx.pharmacy.id,
    p_confirmation: parsed.data.confirmation,
    p_notes: parsed.data.notes,
  });
  if (error) return { ok: false, message: friendlyDbError(error, t), at: Date.now() };
  expirePublicCache(ctx.slug);
  revalidatePath("/admin", "layout");
  return { ok: true, message: t.admin.publish.published, at: Date.now() };
}

export async function reconfirmStock(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin(["owner", "manager"]);
  const { t } = await getDictionary();
  const parsed = confirmationSchema.safeParse({ confirmation: fd.get("confirmation"), confirmed: fd.get("confirmed") ?? "", notes: "" });
  if (!parsed.success) return { ok: false, message: t.admin.common.confirmRequired, fieldErrors: fieldErrorsFrom(parsed.error), at: Date.now() };
  const { error } = await ctx.supabase.rpc("reconfirm_inventory", { p_pharmacy_id: ctx.pharmacy.id, p_confirmation: parsed.data.confirmation });
  if (error) return { ok: false, message: friendlyDbError(error, t), at: Date.now() };
  expirePublicCache(ctx.slug);
  revalidatePath("/admin", "layout");
  return { ok: true, message: t.admin.publish.reconfirmed, at: Date.now() };
}

export async function discardDraft(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin(["owner", "manager"]);
  const { t } = await getDictionary();
  if (!checkbox.parse(fd.get("confirmed") ?? "")) return { ok: false, message: t.admin.common.confirmRequired, at: Date.now() };
  const { error } = await ctx.supabase.rpc("reset_draft_to_published", { p_pharmacy_id: ctx.pharmacy.id });
  if (error) return { ok: false, message: friendlyDbError(error, t), at: Date.now() };
  revalidatePath("/admin", "layout");
  return { ok: true, message: t.admin.publish.discarded, at: Date.now() };
}

export async function restoreSnapshot(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin(["owner"]);
  const { t } = await getDictionary();
  const id = uuid.safeParse(fd.get("snapshot_id"));
  if (!id.success || !checkbox.parse(fd.get("confirmed") ?? "")) return { ok: false, message: t.admin.common.confirmRequired, at: Date.now() };
  const { error } = await ctx.supabase.rpc("restore_inventory_snapshot", {
    p_pharmacy_id: ctx.pharmacy.id,
    p_snapshot_id: id.data,
    p_confirmation: t.admin.publish.restoreConfirm,
  });
  if (error) return { ok: false, message: friendlyDbError(error, t), at: Date.now() };
  expirePublicCache(ctx.slug);
  revalidatePath("/admin", "layout");
  return { ok: true, message: t.admin.publish.restored, at: Date.now() };
}
