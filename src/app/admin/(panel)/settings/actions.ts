"use server";

import { revalidatePath } from "next/cache";
import { isOwner, requireAdmin } from "@/lib/auth";
import { friendlyDbError } from "@/lib/db-errors";
import { uploadMessage } from "@/lib/documents";
import { getDictionary } from "@/lib/i18n";
import { rateLimit } from "@/lib/rate-limit";
import { expirePublicCache } from "@/lib/revalidate";
import { fileFrom, objectPath, prepareUpload } from "@/lib/uploads";
import { type ActionState, checkbox, fieldErrorsFrom, formDataObject } from "@/lib/validation/common";
import { pharmacySettingsSchema } from "@/lib/validation/schemas";

/** Build the business-hours JSON from per-day form fields (day_<n>_open / _close / _closed). */
function hoursFromForm(fd: FormData) {
  const out: Array<{ day: number; open: string; close: string; closed: boolean }> = [];
  for (let day = 0; day < 7; day++) {
    const open = String(fd.get(`day_${day}_open`) ?? "").trim();
    const close = String(fd.get(`day_${day}_close`) ?? "").trim();
    const closed = checkbox.parse(fd.get(`day_${day}_closed`) ?? "");
    if (!open && !close && !closed) continue; // day not specified
    out.push({ day, open: open || "00:00", close: close || "00:00", closed });
  }
  return out;
}

export async function saveSettings(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin(["owner", "manager"]);
  const { t } = await getDictionary();
  const obj = { ...formDataObject(fd), business_hours: JSON.stringify(hoursFromForm(fd)) };
  const parsed = pharmacySettingsSchema.safeParse(obj);
  if (!parsed.success) return { ok: false, message: t.admin.common.saveFailed, fieldErrors: fieldErrorsFrom(parsed.error), at: Date.now() };
  const { confirm: _confirm, ...v } = parsed.data;
  for (const h of v.business_hours) {
    if (!h.closed && h.close <= h.open) {
      return { ok: false, message: t.admin.common.saveFailed, fieldErrors: { [`day_${h.day}_close`]: "Closing time must be after opening time" }, at: Date.now() };
    }
  }
  const { supabase, pharmacy } = ctx;
  // Only the owner may take the website live or offline.
  const is_published = isOwner(ctx.role) ? v.is_published : pharmacy.is_published;

  let logoPath: string | null | undefined;
  const logo = fileFrom(fd, "logo");
  if (logo) {
    if (!(await rateLimit("upload", `admin:${ctx.user.id}`))) return { ok: false, message: "Too many uploads. Please try again later.", at: Date.now() };
    try {
      const prepared = await prepareUpload(logo, "logo");
      const path = objectPath(pharmacy.id, "logo", prepared.ext);
      const up = await supabase.storage.from("public-assets").upload(path, prepared.bytes, { contentType: prepared.contentType, upsert: false });
      if (up.error) return { ok: false, message: t.admin.common.uploadFailed, fieldErrors: { logo: t.admin.common.uploadFailed }, at: Date.now() };
      logoPath = path;
    } catch (e) {
      const msg = uploadMessage(e, t);
      return { ok: false, message: msg, fieldErrors: { logo: msg }, at: Date.now() };
    }
  } else if (checkbox.parse(fd.get("remove_logo") ?? "")) {
    logoPath = null;
  }

  let heroPath: string | null | undefined;
  const hero = fileFrom(fd, "hero_image");
  if (hero) {
    if (!(await rateLimit("upload", `admin:${ctx.user.id}`))) return { ok: false, message: "Too many uploads. Please try again later.", at: Date.now() };
    try {
      const prepared = await prepareUpload(hero, "hero");
      const path = objectPath(pharmacy.id, "hero", prepared.ext);
      const up = await supabase.storage.from("public-assets").upload(path, prepared.bytes, { contentType: prepared.contentType, upsert: false });
      if (up.error) return { ok: false, message: t.admin.common.uploadFailed, fieldErrors: { hero_image: t.admin.common.uploadFailed }, at: Date.now() };
      heroPath = path;
    } catch (e) {
      const msg = uploadMessage(e, t);
      return { ok: false, message: msg, fieldErrors: { hero_image: msg }, at: Date.now() };
    }
  } else if (checkbox.parse(fd.get("remove_hero_image") ?? "")) {
    heroPath = null;
  }

  const { error } = await supabase
    .from("pharmacies")
    .update({
      ...v,
      is_published,
      ...(logoPath !== undefined ? { logo_path: logoPath } : {}),
      ...(heroPath !== undefined ? { hero_image_path: heroPath } : {}),
    })
    .eq("id", pharmacy.id);
  if (error) return { ok: false, message: friendlyDbError(error, t), at: Date.now() };
  if (logoPath !== undefined && pharmacy.logo_path) await supabase.storage.from("public-assets").remove([pharmacy.logo_path]);
  if (heroPath !== undefined && pharmacy.hero_image_path) await supabase.storage.from("public-assets").remove([pharmacy.hero_image_path]);
  expirePublicCache(ctx.slug);
  revalidatePath("/admin", "layout");
  return { ok: true, message: t.admin.settings.saved, at: Date.now() };
}
