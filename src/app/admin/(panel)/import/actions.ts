"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { friendlyDbError } from "@/lib/db-errors";
import { getDictionary } from "@/lib/i18n";
import { mappingFromForm, savedFromMapping } from "@/lib/import/mapping";
import { validateRows } from "@/lib/import/normalize";
import { type ActionState, checkbox, uuid } from "@/lib/validation/common";

async function loadJob(jobId: unknown) {
  const ctx = await requireAdmin(["owner", "manager"]);
  const id = uuid.safeParse(jobId);
  if (!id.success) return { ctx, job: null };
  const { data: job } = await ctx.supabase.from("import_jobs").select("*").eq("id", id.data).eq("pharmacy_id", ctx.pharmacy.id).maybeSingle();
  return { ctx, job };
}

export async function validateImport(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { t } = await getDictionary();
  const { ctx, job } = await loadJob(fd.get("job_id"));
  if (!job) return { ok: false, message: t.common.error, at: Date.now() };
  if (!["uploaded", "validated"].includes(job.status as string)) return { ok: false, message: t.common.error, at: Date.now() };
  const headers = job.headers as string[];
  const mapping = mappingFromForm(fd, headers.length);
  if (mapping.name === undefined) {
    return { ok: false, message: t.admin.common.saveFailed, fieldErrors: { map_name: t.common.required }, at: Date.now() };
  }
  const mode = fd.get("mode") === "full_replace" ? "full_replace" : "partial_update";
  const defaultPriceUnit = String(fd.get("default_price_unit") ?? "").trim().slice(0, 60) || null;
  const { supabase, pharmacy } = ctx;

  // Read the staged raw rows.
  const raw: Array<{ line: number; cells: string[] }> = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("import_job_rows")
      .select("row_number, raw")
      .eq("job_id", job.id)
      .order("row_number")
      .range(from, from + 999);
    if (error) return { ok: false, message: friendlyDbError(error, t), at: Date.now() };
    for (const r of data ?? []) raw.push({ line: r.row_number as number, cells: (r.raw as unknown[]).map((c) => String(c ?? "")) });
    if (!data || data.length < 1000) break;
  }

  const validated = validateRows(raw, mapping, { pharmacyType: pharmacy.pharmacy_type, defaultPriceUnit });

  // Replace staged rows with validated rows (delete + insert keeps the job atomic from the user's view:
  // nothing is applied to the draft until "Apply" is confirmed).
  const del = await supabase.from("import_job_rows").delete().eq("job_id", job.id);
  if (del.error) return { ok: false, message: friendlyDbError(del.error, t), at: Date.now() };
  for (let i = 0; i < validated.length; i += 1000) {
    const rows = validated.slice(i, i + 1000).map((v) => ({
      job_id: job.id,
      pharmacy_id: pharmacy.id,
      row_number: v.rowNumber,
      raw: v.raw,
      data: v.data,
      status: v.status,
      errors: v.messages,
    }));
    const ins = await supabase.from("import_job_rows").insert(rows);
    if (ins.error) return { ok: false, message: friendlyDbError(ins.error, t), at: Date.now() };
  }

  const upd = await supabase.from("import_jobs").update({ mode, column_mapping: mapping }).eq("id", job.id);
  if (upd.error) return { ok: false, message: friendlyDbError(upd.error, t), at: Date.now() };
  const cls = await supabase.rpc("classify_import_job", { p_job_id: job.id });
  if (cls.error) return { ok: false, message: friendlyDbError(cls.error, t), at: Date.now() };

  if (checkbox.parse(fd.get("remember") ?? "")) {
    await supabase.from("pharmacy_settings").update({ import_column_mapping: savedFromMapping(headers, mapping) }).eq("pharmacy_id", pharmacy.id);
  }
  revalidatePath(`/admin/import/${job.id}`);
  return { ok: true, message: t.admin.import.preview, at: Date.now() };
}

export async function applyImport(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { t } = await getDictionary();
  const { ctx, job } = await loadJob(fd.get("job_id"));
  if (!job) return { ok: false, message: t.common.error, at: Date.now() };
  if (job.mode === "full_replace" && (job.remove_count as number) > 0 && !checkbox.parse(fd.get("confirm_full") ?? "")) {
    return { ok: false, message: t.admin.common.confirmRequired, fieldErrors: { confirm_full: t.admin.common.confirmRequired }, at: Date.now() };
  }
  const { error } = await ctx.supabase.rpc("apply_import_job", { p_job_id: job.id });
  if (error) return { ok: false, message: friendlyDbError(error, t), at: Date.now() };
  revalidatePath("/admin", "layout");
  redirect("/admin/publish?imported=1");
}

export async function cancelImport(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { t } = await getDictionary();
  const { ctx, job } = await loadJob(fd.get("job_id"));
  if (!job) return { ok: false, message: t.common.error, at: Date.now() };
  const { error } = await ctx.supabase
    .from("import_jobs")
    .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
    .eq("id", job.id)
    .in("status", ["uploaded", "validated"]);
  if (error) return { ok: false, message: friendlyDbError(error, t), at: Date.now() };
  await ctx.supabase.from("import_job_rows").delete().eq("job_id", job.id);
  revalidatePath("/admin/import");
  redirect("/admin/import?cancelled=1");
}
