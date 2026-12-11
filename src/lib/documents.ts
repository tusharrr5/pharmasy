import "server-only";
import { type AdminContext, isOwner } from "@/lib/auth";
import { friendlyDbError } from "@/lib/db-errors";
import type { Dictionary } from "@/lib/i18n/en";
import { rateLimit } from "@/lib/rate-limit";
import { UploadError, objectPath, prepareUpload } from "@/lib/uploads";

export function uploadMessage(e: unknown, t: Dictionary): string {
  if (e instanceof UploadError) {
    if (e.reason === "too_large") return t.admin.common.fileTooLarge;
    if (e.reason === "unsafe") return "This PDF contains scripts, forms or attachments. Please upload a plain scanned copy.";
    return t.admin.common.fileType;
  }
  return t.admin.common.uploadFailed;
}

/**
 * Upload a redacted document to the PRIVATE documents bucket and register it.
 * Documents are never public on upload; publication is a separate owner step.
 */
export async function storeDocument(
  ctx: AdminContext,
  file: File,
  opts: { kind: "licence" | "price_list" | "other"; title: string; redacted: boolean; publish: boolean },
  t: Dictionary,
): Promise<{ id: string } | { error: string }> {
  if (!(await rateLimit("upload", `admin:${ctx.user.id}`))) return { error: "Too many uploads. Please try again later." };
  let prepared;
  try {
    prepared = await prepareUpload(file, "document");
  } catch (e) {
    return { error: uploadMessage(e, t) };
  }
  const path = objectPath(ctx.pharmacy.id, opts.kind, prepared.ext);
  const up = await ctx.supabase.storage.from("documents").upload(path, prepared.bytes, { contentType: prepared.contentType, upsert: false });
  if (up.error) return { error: t.admin.common.uploadFailed };
  const ins = await ctx.supabase
    .from("uploaded_documents")
    .insert({
      pharmacy_id: ctx.pharmacy.id,
      kind: opts.kind,
      title: opts.title.slice(0, 200),
      storage_path: path,
      original_name: file.name.slice(0, 255),
      mime_type: prepared.contentType,
      size_bytes: prepared.size,
      is_redacted: opts.redacted,
      is_public: false,
      created_by: ctx.user.id,
    })
    .select("id")
    .single();
  if (ins.error) {
    await ctx.supabase.storage.from("documents").remove([path]);
    return { error: friendlyDbError(ins.error, t) };
  }
  if (opts.publish && opts.redacted && isOwner(ctx.role)) {
    const pub = await ctx.supabase
      .from("uploaded_documents")
      .update({ is_public: true, publication_authorized_by: ctx.user.id, publication_authorized_at: new Date().toISOString() })
      .eq("id", ins.data.id);
    if (pub.error) return { error: friendlyDbError(pub.error, t) };
  }
  return { id: ins.data.id as string };
}

