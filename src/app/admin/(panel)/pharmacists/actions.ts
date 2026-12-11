"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { friendlyDbError } from "@/lib/db-errors";
import { uploadMessage } from "@/lib/documents";
import { getDictionary } from "@/lib/i18n";
import { rateLimit } from "@/lib/rate-limit";
import { expirePublicCache } from "@/lib/revalidate";
import { fileFrom, objectPath, prepareUpload } from "@/lib/uploads";
import { type ActionState, checkbox, fieldErrorsFrom, formDataObject, uuid } from "@/lib/validation/common";
import { pharmacistSchema } from "@/lib/validation/schemas";

export async function savePharmacist(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin(["owner", "manager"]);
  const { t } = await getDictionary();
  const parsed = pharmacistSchema.safeParse(formDataObject(fd));
  if (!parsed.success) return { ok: false, message: t.admin.common.saveFailed, fieldErrors: fieldErrorsFrom(parsed.error), at: Date.now() };
  const { confirm: _confirm, ...v } = parsed.data;
  const idRaw = fd.get("id");
  const id = idRaw ? uuid.safeParse(idRaw) : null;
  if (id && !id.success) return { ok: false, message: t.common.error, at: Date.now() };
  const { supabase, pharmacy } = ctx;

  let previous: { photo_path: string | null } | null = null;
  if (id?.success) {
    const prev = await supabase.from("pharmacists").select("photo_path").eq("id", id.data).eq("pharmacy_id", pharmacy.id).maybeSingle();
    if (!prev.data) return { ok: false, message: t.common.error, at: Date.now() };
    previous = { photo_path: prev.data.photo_path as string | null };
  }

  let photoPath: string | null | undefined;
  const photo = fileFrom(fd, "photo");
  if (photo) {
    if (!(await rateLimit("upload", `admin:${ctx.user.id}`))) return { ok: false, message: "Too many uploads. Please try again later.", at: Date.now() };
    try {
      const prepared = await prepareUpload(photo, "photo");
      const path = objectPath(pharmacy.id, "pharmacists", prepared.ext);
      const up = await supabase.storage.from("public-assets").upload(path, prepared.bytes, { contentType: prepared.contentType, upsert: false });
      if (up.error) return { ok: false, message: t.admin.common.uploadFailed, fieldErrors: { photo: t.admin.common.uploadFailed }, at: Date.now() };
      photoPath = path;
    } catch (e) {
      const msg = uploadMessage(e, t);
      return { ok: false, message: msg, fieldErrors: { photo: msg }, at: Date.now() };
    }
  } else if (checkbox.parse(fd.get("remove_photo") ?? "")) {
    photoPath = null;
  }

  const row = { ...v, ...(photoPath !== undefined ? { photo_path: photoPath } : {}) };
  if (v.is_primary) {
    // Only one pharmacist in charge at a time.
    await supabase.from("pharmacists").update({ is_primary: false }).eq("pharmacy_id", pharmacy.id).eq("is_primary", true);
  }
  if (id?.success) {
    const upd = await supabase.from("pharmacists").update(row).eq("id", id.data).eq("pharmacy_id", pharmacy.id);
    if (upd.error) return { ok: false, message: friendlyDbError(upd.error, t), at: Date.now() };
  } else {
    const ins = await supabase.from("pharmacists").insert({ pharmacy_id: pharmacy.id, ...row });
    if (ins.error) return { ok: false, message: friendlyDbError(ins.error, t), at: Date.now() };
  }
  // Replaced or removed photos are deleted from public storage.
  if (photoPath !== undefined && previous?.photo_path) {
    await supabase.storage.from("public-assets").remove([previous.photo_path]);
  }
  expirePublicCache(ctx.slug);
  revalidatePath("/admin", "layout");
  redirect("/admin/pharmacists?saved=1");
}

/**
 * Archive keeps the private record (history) but removes the person from the
 * public site and deletes their photograph from public storage.
 */
export async function setPharmacistArchived(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin(["owner", "manager"]);
  const { t } = await getDictionary();
  const id = uuid.safeParse(fd.get("id"));
  if (!id.success) return { ok: false, message: t.common.error, at: Date.now() };
  const archive = fd.get("archive") === "1";
  const { data: prev } = await ctx.supabase.from("pharmacists").select("photo_path").eq("id", id.data).eq("pharmacy_id", ctx.pharmacy.id).maybeSingle();
  if (!prev) return { ok: false, message: t.common.error, at: Date.now() };
  const patch = archive ? { archived_at: new Date().toISOString(), is_primary: false, photo_path: null } : { archived_at: null };
  const { error } = await ctx.supabase.from("pharmacists").update(patch).eq("id", id.data).eq("pharmacy_id", ctx.pharmacy.id);
  if (error) return { ok: false, message: friendlyDbError(error, t), at: Date.now() };
  if (archive && prev.photo_path) await ctx.supabase.storage.from("public-assets").remove([prev.photo_path as string]);
  expirePublicCache(ctx.slug);
  revalidatePath("/admin", "layout");
  return { ok: true, message: t.admin.common.saved, at: Date.now() };
}
