"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { friendlyDbError } from "@/lib/db-errors";
import { getDictionary } from "@/lib/i18n";
import { expirePublicCache } from "@/lib/revalidate";
import { type ActionState, fieldErrorsFrom, formDataObject } from "@/lib/validation/common";
import { disclosureSettingsSchema } from "@/lib/validation/schemas";

export async function saveDisclosure(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin(["owner", "manager"]);
  const { t } = await getDictionary();
  const parsed = disclosureSettingsSchema.safeParse({
    ...formDataObject(fd),
    public_inventory_fields: fd.getAll("public_inventory_fields").map(String),
  });
  if (!parsed.success) return { ok: false, message: t.admin.common.saveFailed, fieldErrors: fieldErrorsFrom(parsed.error), at: Date.now() };
  const v = parsed.data;
  const { supabase, pharmacy } = ctx;
  const s = await supabase
    .from("pharmacy_settings")
    .update({
      public_inventory_fields: [...new Set(v.public_inventory_fields)],
      low_stock_threshold: v.low_stock_threshold,
      near_expiry_days: v.near_expiry_days,
      show_price_list: v.show_price_list,
      price_list_note: v.price_list_note,
      disclosure_note: v.disclosure_note,
    })
    .eq("pharmacy_id", pharmacy.id);
  if (s.error) return { ok: false, message: friendlyDbError(s.error, t), at: Date.now() };
  const r = await supabase
    .from("reminder_settings")
    .update({
      enabled: v.reminders_enabled,
      update_interval_days: v.update_interval_days,
      reminder_weekday: v.reminder_weekday,
      notify_emails: v.notify_emails,
    })
    .eq("pharmacy_id", pharmacy.id);
  if (r.error) return { ok: false, message: friendlyDbError(r.error, t), at: Date.now() };
  expirePublicCache(ctx.slug);
  revalidatePath("/admin", "layout");
  return { ok: true, message: t.admin.disclosureSettings.saved, at: Date.now() };
}
