"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { friendlyDbError } from "@/lib/db-errors";
import { getDictionary } from "@/lib/i18n";
import { expirePublicCache } from "@/lib/revalidate";
import { storeDocument } from "@/lib/documents";
import { fileFrom } from "@/lib/uploads";
import { type ActionState, checkbox, fieldErrorsFrom, formDataObject, uuid } from "@/lib/validation/common";
import { licenceSchema } from "@/lib/validation/schemas";

export async function saveLicence(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin(["owner", "manager"]);
  const { t } = await getDictionary();
  const parsed = licenceSchema.safeParse(formDataObject(fd));
  if (!parsed.success) return { ok: false, message: t.admin.common.saveFailed, fieldErrors: fieldErrorsFrom(parsed.error), at: Date.now() };
  const { confirm: _confirm, ...v } = parsed.data;
  const idRaw = fd.get("id");
  const id = idRaw ? uuid.safeParse(idRaw) : null;
  if (id && !id.success) return { ok: false, message: t.common.error, at: Date.now() };

  const file = fileFrom(fd, "document");
  const redacted = checkbox.parse(fd.get("redacted") ?? "");
  const publish = checkbox.parse(fd.get("publish_document") ?? "");
  let documentId: string | undefined;
  if (file) {
    if (!redacted) return { ok: false, message: t.admin.common.saveFailed, fieldErrors: { redacted: t.admin.common.confirmRequired }, at: Date.now() };
    const doc = await storeDocument(ctx, file, { kind: "licence", title: `Licence ${v.licence_number}`, redacted, publish }, t);
    if ("error" in doc) return { ok: false, message: doc.error, fieldErrors: { document: doc.error }, at: Date.now() };
    documentId = doc.id;
  }

  const row = { ...v, ...(documentId ? { document_id: documentId } : {}) };
  if (id?.success) {
    const prev = await ctx.supabase.from("pharmacy_licences").select("document_id").eq("id", id.data).eq("pharmacy_id", ctx.pharmacy.id).maybeSingle();
    if (!prev.data) return { ok: false, message: t.common.error, at: Date.now() };
    const upd = await ctx.supabase.from("pharmacy_licences").update(row).eq("id", id.data).eq("pharmacy_id", ctx.pharmacy.id);
    if (upd.error) return { ok: false, message: friendlyDbError(upd.error, t), at: Date.now() };
    // A replaced document is withdrawn from public view and archived (kept for the record).
    if (documentId && prev.data.document_id) {
      await ctx.supabase
        .from("uploaded_documents")
        .update({ is_public: false, archived_at: new Date().toISOString() })
        .eq("id", prev.data.document_id as string);
    }
  } else {
    const ins = await ctx.supabase.from("pharmacy_licences").insert({ pharmacy_id: ctx.pharmacy.id, ...row });
    if (ins.error) return { ok: false, message: friendlyDbError(ins.error, t), at: Date.now() };
  }
  expirePublicCache(ctx.slug);
  revalidatePath("/admin", "layout");
  redirect("/admin/licences?saved=1");
}

export async function setLicenceArchived(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin(["owner", "manager"]);
  const { t } = await getDictionary();
  const id = uuid.safeParse(fd.get("id"));
  if (!id.success) return { ok: false, message: t.common.error, at: Date.now() };
  const archive = fd.get("archive") === "1";
  const patch = archive ? { archived_at: new Date().toISOString(), status: "superseded" } : { archived_at: null };
  const { error } = await ctx.supabase.from("pharmacy_licences").update(patch).eq("id", id.data).eq("pharmacy_id", ctx.pharmacy.id);
  if (error) return { ok: false, message: friendlyDbError(error, t), at: Date.now() };
  expirePublicCache(ctx.slug);
  revalidatePath("/admin", "layout");
  return { ok: true, message: t.admin.common.saved, at: Date.now() };
}

/** Owner-only: publish or withdraw a redacted document. */
export async function setDocumentPublic(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin(["owner"]);
  const { t } = await getDictionary();
  const id = uuid.safeParse(fd.get("document_id"));
  if (!id.success) return { ok: false, message: t.common.error, at: Date.now() };
  const makePublic = fd.get("public") === "1";
  if (makePublic && !checkbox.parse(fd.get("redacted") ?? "")) {
    return { ok: false, message: t.admin.common.confirmRequired, fieldErrors: { redacted: t.admin.common.confirmRequired }, at: Date.now() };
  }
  const patch = makePublic
    ? { is_redacted: true, is_public: true, publication_authorized_by: ctx.user.id, publication_authorized_at: new Date().toISOString() }
    : { is_public: false };
  const { error } = await ctx.supabase.from("uploaded_documents").update(patch).eq("id", id.data).eq("pharmacy_id", ctx.pharmacy.id);
  if (error) return { ok: false, message: friendlyDbError(error, t), at: Date.now() };
  expirePublicCache(ctx.slug);
  revalidatePath("/admin", "layout");
  return { ok: true, message: t.admin.common.saved, at: Date.now() };
}
