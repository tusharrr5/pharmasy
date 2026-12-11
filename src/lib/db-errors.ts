import type { Dictionary } from "@/lib/i18n/en";

/** Map database errors to user-facing messages without leaking internals. */
export function friendlyDbError(error: { code?: string; message?: string } | null | undefined, t: Dictionary): string {
  if (!error) return t.common.error;
  const msg = error.message ?? "";
  if (error.code === "42501" || /permission denied|not authorised|row-level security/i.test(msg)) return t.admin.common.notAllowed;
  if (/unpublished changes/i.test(msg)) return t.admin.publish.reconfirmBlocked;
  if (/draft inventory is empty/i.test(msg)) return t.admin.publish.emptyDraft;
  if (/confirmation is required/i.test(msg)) return t.admin.common.confirmRequired;
  if (error.code === "23505") return "This record already exists (duplicate).";
  if (error.code === "23514" || error.code === "22P02") return t.admin.common.saveFailed;
  console.error("database error", error.code, msg);
  return t.common.error;
}
