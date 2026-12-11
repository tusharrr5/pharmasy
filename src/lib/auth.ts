import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { serverSupabase } from "@/lib/supabase/server";
import type { MemberRole, PharmacyRow } from "@/lib/supabase/types";
import { currentSlug } from "@/lib/tenant";

export type AdminContext = {
  supabase: Awaited<ReturnType<typeof serverSupabase>>;
  user: { id: string; email: string | null };
  pharmacy: PharmacyRow;
  role: MemberRole;
  displayName: string;
  slug: string;
};

export type AdminContextResult =
  | { ok: true; ctx: AdminContext }
  | { ok: false; reason: "unauthenticated" | "forbidden" | "no-pharmacy" };

/**
 * Authenticates the user (token verified by Supabase Auth) and checks that the
 * user is a member of the pharmacy served on this host. Every admin page and
 * server action calls this; RLS enforces the same rules again in the database.
 */
export const getAdminContext = cache(async (): Promise<AdminContextResult> => {
  const slug = await currentSlug();
  if (!slug) return { ok: false, reason: "no-pharmacy" };
  const supabase = await serverSupabase();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) return { ok: false, reason: "unauthenticated" };
  const user = userData.user;

  const { data: pharmacy } = await supabase.from("pharmacies").select("*").eq("slug", slug).maybeSingle();
  if (!pharmacy) return { ok: false, reason: "forbidden" };
  const { data: membership } = await supabase
    .from("pharmacy_users")
    .select("role, display_name")
    .eq("pharmacy_id", (pharmacy as PharmacyRow).id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!membership) return { ok: false, reason: "forbidden" };

  return {
    ok: true,
    ctx: {
      supabase,
      user: { id: user.id, email: user.email ?? null },
      pharmacy: pharmacy as PharmacyRow,
      role: membership.role as MemberRole,
      displayName: membership.display_name as string,
      slug,
    },
  };
});

/** For pages and server actions: redirect to login unless the user may act on this pharmacy. */
export async function requireAdmin(roles?: MemberRole[]): Promise<AdminContext> {
  const result = await getAdminContext();
  if (!result.ok) {
    if (result.reason === "unauthenticated") redirect("/admin/login");
    redirect(`/admin/login?error=${result.reason === "forbidden" ? "forbidden" : "no-pharmacy"}`);
  }
  if (roles && !roles.includes(result.ctx.role)) redirect("/admin?error=not-allowed");
  return result.ctx;
}

export const canManage = (role: MemberRole) => role === "owner" || role === "manager";
export const isOwner = (role: MemberRole) => role === "owner";
