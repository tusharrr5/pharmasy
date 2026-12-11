import type { Dictionary } from "@/lib/i18n/en";
import type { PharmacyRow } from "@/lib/supabase/types";

export type MissingKey = keyof Dictionary["admin"]["missing"];

/**
 * Internal readiness check. This is NOT a compliance verdict: it only lists
 * information the template expects before the site is useful to the public.
 */
export function missingDisclosureFields(input: {
  pharmacy: Pick<PharmacyRow, "legal_name" | "address_line1" | "pin_code" | "district" | "phone" | "website_url" | "business_hours" | "pharmacy_type">;
  /** Inventory fields the pharmacy has chosen to publish (pharmacy_settings.public_inventory_fields). */
  publicFields: string[];
  licences: Array<{ holder_name: string | null }>;
  pharmacists: Array<{ photo_path: string | null }>;
  hasPublishedStock: boolean;
}): MissingKey[] {
  const { pharmacy: p } = input;
  const missing: MissingKey[] = [];
  if (!p.legal_name?.trim()) missing.push("legal_name");
  if (!p.address_line1?.trim()) missing.push("address");
  if (!/^[1-9][0-9]{5}$/.test(p.pin_code ?? "")) missing.push("pin_code");
  if (!p.district?.trim()) missing.push("district");
  if (!p.phone) missing.push("phone");
  if (input.licences.length === 0) missing.push("licence");
  else if (input.licences.some((l) => !l.holder_name?.trim())) missing.push("licence_holder");
  if (input.pharmacists.length === 0) missing.push("pharmacist");
  else if (input.pharmacists.some((ph) => !ph.photo_path)) missing.push("pharmacist_photo");
  if (!input.hasPublishedStock) missing.push("stock");
  if (!p.website_url) missing.push("website_url");
  if (!Array.isArray(p.business_hours) || p.business_hours.length === 0) missing.push("hours");
  // Reported hospital-pharmacy item: purchase price shown beside selling price.
  if (p.pharmacy_type === "hospital" && !(input.publicFields.includes("purchase_price") && input.publicFields.includes("selling_price"))) {
    missing.push("hospital_prices");
  }
  return missing;
}
