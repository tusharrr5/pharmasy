"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { friendlyDbError } from "@/lib/db-errors";
import { getDictionary } from "@/lib/i18n";
import { fmt } from "@/lib/i18n/format";
import { medicineIdentityKey } from "@/lib/inventory/identity";
import { type ActionState, fieldErrorsFrom, formDataObject, uuid } from "@/lib/validation/common";
import { type MedicineValues, medicineSchema } from "@/lib/validation/schemas";

function medicineFields(v: MedicineValues) {
  return {
    name: v.name,
    generic_name: v.generic_name,
    brand_name: v.brand_name,
    manufacturer: v.manufacturer,
    strength: v.strength,
    dosage_form: v.dosage_form,
    pack_size: v.pack_size,
  };
}

function draftFields(v: MedicineValues, userId: string) {
  return {
    batch_number: v.batch_number,
    expiry_date: v.expiry_date,
    quantity: v.quantity,
    stock_unit: v.stock_unit,
    availability: v.availability,
    mrp_paise: v.mrp,
    selling_price_paise: v.selling_price,
    purchase_price_paise: v.purchase_price,
    ptr_paise: v.ptr,
    ptc_paise: v.ptc,
    price_unit: v.price_unit,
    updated_by: userId,
  };
}

export async function createMedicine(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin();
  const { t } = await getDictionary();
  const parsed = medicineSchema.safeParse(formDataObject(fd));
  if (!parsed.success) return { ok: false, message: t.admin.common.saveFailed, fieldErrors: fieldErrorsFrom(parsed.error), at: Date.now() };
  const v = parsed.data;
  const { supabase, pharmacy } = ctx;

  const key = medicineIdentityKey(v);
  let medicineId: string | null = null;
  const existing = await supabase.from("medicines").select("id, archived_at").eq("pharmacy_id", pharmacy.id).eq("identity_key", key).maybeSingle();
  if (existing.error) return { ok: false, message: friendlyDbError(existing.error, t), at: Date.now() };
  if (existing.data) {
    medicineId = existing.data.id as string;
    const upd = await supabase.from("medicines").update({ ...medicineFields(v), archived_at: null }).eq("id", medicineId);
    if (upd.error) return { ok: false, message: friendlyDbError(upd.error, t), at: Date.now() };
  } else {
    const ins = await supabase.from("medicines").insert({ pharmacy_id: pharmacy.id, ...medicineFields(v) }).select("id").single();
    if (ins.error) return { ok: false, message: friendlyDbError(ins.error, t), at: Date.now() };
    medicineId = ins.data.id as string;
  }
  const draft = await supabase.from("inventory_drafts").insert({ pharmacy_id: pharmacy.id, medicine_id: medicineId, ...draftFields(v, ctx.user.id) });
  if (draft.error) {
    if (draft.error.code === "23505") {
      return { ok: false, message: t.admin.common.saveFailed, fieldErrors: { batch_number: "This medicine already has this batch in the draft. Edit it instead." }, at: Date.now() };
    }
    return { ok: false, message: friendlyDbError(draft.error, t), at: Date.now() };
  }
  revalidatePath("/admin", "layout");
  redirect("/admin/inventory?saved=1");
}

export async function updateMedicine(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin();
  const { t } = await getDictionary();
  const id = uuid.safeParse(fd.get("draft_id"));
  if (!id.success) return { ok: false, message: t.common.error, at: Date.now() };
  const parsed = medicineSchema.safeParse(formDataObject(fd));
  if (!parsed.success) return { ok: false, message: t.admin.common.saveFailed, fieldErrors: fieldErrorsFrom(parsed.error), at: Date.now() };
  const v = parsed.data;
  const { supabase, pharmacy } = ctx;
  const row = await supabase.from("inventory_drafts").select("id, medicine_id").eq("id", id.data).eq("pharmacy_id", pharmacy.id).maybeSingle();
  if (row.error || !row.data) return { ok: false, message: t.admin.common.notAllowed, at: Date.now() };

  const med = await supabase.from("medicines").update(medicineFields(v)).eq("id", row.data.medicine_id as string).eq("pharmacy_id", pharmacy.id);
  if (med.error) {
    if (med.error.code === "23505") return { ok: false, message: "Another medicine with the same name, strength, manufacturer and pack already exists.", at: Date.now() };
    return { ok: false, message: friendlyDbError(med.error, t), at: Date.now() };
  }
  const d = await supabase.from("inventory_drafts").update(draftFields(v, ctx.user.id)).eq("id", id.data).eq("pharmacy_id", pharmacy.id);
  if (d.error) {
    if (d.error.code === "23505") return { ok: false, message: t.admin.common.saveFailed, fieldErrors: { batch_number: "This batch already exists for this medicine." }, at: Date.now() };
    return { ok: false, message: friendlyDbError(d.error, t), at: Date.now() };
  }
  revalidatePath("/admin", "layout");
  return { ok: true, message: t.admin.common.saved, at: Date.now() };
}

export async function deleteBatch(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin();
  const { t } = await getDictionary();
  const id = uuid.safeParse(fd.get("draft_id"));
  if (!id.success) return { ok: false, message: t.common.error, at: Date.now() };
  const { error } = await ctx.supabase.from("inventory_drafts").delete().eq("id", id.data).eq("pharmacy_id", ctx.pharmacy.id);
  if (error) return { ok: false, message: friendlyDbError(error, t), at: Date.now() };
  revalidatePath("/admin", "layout");
  redirect("/admin/inventory?saved=1");
}

export async function setMedicineArchived(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin();
  const { t } = await getDictionary();
  const id = uuid.safeParse(fd.get("medicine_id"));
  const archive = fd.get("archive") === "1";
  if (!id.success) return { ok: false, message: t.common.error, at: Date.now() };
  const { error } = await ctx.supabase
    .from("medicines")
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq("id", id.data)
    .eq("pharmacy_id", ctx.pharmacy.id);
  if (error) return { ok: false, message: friendlyDbError(error, t), at: Date.now() };
  revalidatePath("/admin", "layout");
  return { ok: true, message: t.admin.common.saved, at: Date.now() };
}

/** Bulk quantity update from the inventory list ("quick stock update"). */
export async function bulkUpdateQuantities(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin();
  const { t } = await getDictionary();
  const changes: Array<{ id: string; quantity: string | null }> = [];
  const errors: Record<string, string> = {};
  for (const [key, raw] of fd.entries()) {
    if (typeof raw !== "string" || !key.startsWith("qty_")) continue;
    const id = key.slice(4);
    if (!uuid.safeParse(id).success) continue;
    const original = fd.get(`orig_${id}`);
    const value = raw.trim().replace(/,/g, "");
    if (value === (typeof original === "string" ? original : "")) continue;
    if (value !== "" && !/^\d{1,9}(\.\d{1,3})?$/.test(value)) {
      errors[key] = t.admin.inventory.quantityHelp;
      continue;
    }
    changes.push({ id, quantity: value === "" ? null : value });
  }
  if (Object.keys(errors).length > 0) return { ok: false, message: t.admin.common.saveFailed, fieldErrors: errors, at: Date.now() };
  if (changes.length > 500) return { ok: false, message: t.common.error, at: Date.now() };
  for (const c of changes) {
    const { error } = await ctx.supabase
      .from("inventory_drafts")
      .update({ quantity: c.quantity, updated_by: ctx.user.id })
      .eq("id", c.id)
      .eq("pharmacy_id", ctx.pharmacy.id);
    if (error) return { ok: false, message: friendlyDbError(error, t), at: Date.now() };
  }
  revalidatePath("/admin", "layout");
  return { ok: true, message: fmt(t.admin.inventory.quantitiesSaved, { count: changes.length }), at: Date.now() };
}
