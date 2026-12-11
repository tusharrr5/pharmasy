import "server-only";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { publicSupabase } from "@/lib/supabase/public";
import type {
  PublicDocument,
  PublicInventoryRow,
  PublicLicence,
  PublicPharmacist,
  PublicPharmacyProfile,
} from "@/lib/supabase/types";
import { currentSlug, pharmacyTag } from "@/lib/tenant";

/**
 * Public data access. Every query goes through the curated public_* views /
 * search_public_inventory() using the anon key, so only allow-listed public
 * fields can ever be returned. Results are cached per pharmacy and invalidated
 * by tag whenever the owner publishes or edits disclosed information.
 */

const REVALIDATE_SECONDS = 300;

export const getProfileBySlug = (slug: string) =>
  unstable_cache(
    async (): Promise<PublicPharmacyProfile | null> => {
      const { data, error } = await publicSupabase().from("public_pharmacy_profiles").select("*").eq("slug", slug).maybeSingle();
      if (error) throw new Error(`Profile query failed: ${error.message}`);
      return (data as PublicPharmacyProfile | null) ?? null;
    },
    ["public-profile", slug],
    { tags: [pharmacyTag(slug)], revalidate: REVALIDATE_SECONDS },
  )();

export type PublicBundle = {
  profile: PublicPharmacyProfile;
  licences: PublicLicence[];
  pharmacists: PublicPharmacist[];
  documents: PublicDocument[];
};

export const getBundleBySlug = (slug: string) =>
  unstable_cache(
    async (): Promise<PublicBundle | null> => {
      const sb = publicSupabase();
      const { data: profile, error } = await sb.from("public_pharmacy_profiles").select("*").eq("slug", slug).maybeSingle();
      if (error) throw new Error(`Profile query failed: ${error.message}`);
      if (!profile) return null;
      const id = (profile as PublicPharmacyProfile).id;
      const [lic, ph, docs] = await Promise.all([
        sb.from("public_licences").select("*").eq("pharmacy_id", id).order("display_order").order("licence_number"),
        sb.from("public_pharmacists").select("*").eq("pharmacy_id", id).order("is_primary", { ascending: false }).order("display_order").order("full_name"),
        sb.from("public_documents").select("*").eq("pharmacy_id", id).order("title"),
      ]);
      for (const r of [lic, ph, docs]) if (r.error) throw new Error(`Public query failed: ${r.error.message}`);
      return {
        profile: profile as PublicPharmacyProfile,
        licences: (lic.data ?? []) as PublicLicence[],
        pharmacists: (ph.data ?? []) as PublicPharmacist[],
        documents: (docs.data ?? []) as PublicDocument[],
      };
    },
    ["public-bundle", slug],
    { tags: [pharmacyTag(slug)], revalidate: REVALIDATE_SECONDS },
  )();

/** Bundle for the pharmacy of the current request. */
export const getCurrentBundle = cache(async (): Promise<{ slug: string | null; bundle: PublicBundle | null }> => {
  const slug = await currentSlug();
  if (!slug) return { slug: null, bundle: null };
  return { slug, bundle: await getBundleBySlug(slug) };
});

export type InventoryQuery = {
  q?: string;
  manufacturer?: string;
  availability?: string;
  expiry?: string;
  page: number;
  pageSize: number;
};

export type InventoryPage = { rows: PublicInventoryRow[]; total: number };

export const searchInventory = (slug: string, pharmacyId: string, query: InventoryQuery) =>
  unstable_cache(
    async (): Promise<InventoryPage> => {
      const { data, error } = await publicSupabase().rpc("search_public_inventory", {
        p_pharmacy_id: pharmacyId,
        p_query: query.q ?? null,
        p_manufacturer: query.manufacturer ?? null,
        p_availability: query.availability ?? null,
        p_expiry: query.expiry ?? null,
        p_limit: query.pageSize,
        p_offset: (query.page - 1) * query.pageSize,
      });
      if (error) throw new Error(`Inventory search failed: ${error.message}`);
      const rows = (data ?? []) as PublicInventoryRow[];
      return { rows, total: rows.length > 0 ? Number(rows[0]?.total_count ?? 0) : 0 };
    },
    ["public-inventory", slug, pharmacyId, JSON.stringify(query)],
    { tags: [pharmacyTag(slug)], revalidate: REVALIDATE_SECONDS },
  )();

export const getManufacturers = (slug: string, pharmacyId: string) =>
  unstable_cache(
    async (): Promise<Array<{ manufacturer: string; item_count: number }>> => {
      const { data, error } = await publicSupabase()
        .from("public_inventory_manufacturers")
        .select("manufacturer,item_count")
        .eq("pharmacy_id", pharmacyId)
        .order("manufacturer")
        .limit(2000);
      if (error) throw new Error(`Manufacturer query failed: ${error.message}`);
      return (data ?? []) as Array<{ manufacturer: string; item_count: number }>;
    },
    ["public-manufacturers", slug, pharmacyId],
    { tags: [pharmacyTag(slug)], revalidate: REVALIDATE_SECONDS },
  )();

/** Iterate over the complete public stock list in pages (for CSV download / print). */
export async function* iteratePublicInventory(pharmacyId: string, pageSize = 1000): AsyncGenerator<PublicInventoryRow[]> {
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await publicSupabase().rpc("search_public_inventory", {
      p_pharmacy_id: pharmacyId,
      p_limit: pageSize,
      p_offset: offset,
    });
    if (error) throw new Error(`Inventory export failed: ${error.message}`);
    const rows = (data ?? []) as PublicInventoryRow[];
    if (rows.length === 0) return;
    yield rows;
    if (rows.length < pageSize) return;
  }
}
