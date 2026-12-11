/** Canonical inventory fields used by the editor, importer, exports and public views. */

export const IMPORT_FIELDS = [
  "name",
  "generic_name",
  "brand_name",
  "manufacturer",
  "strength",
  "dosage_form",
  "pack_size",
  "batch_number",
  "expiry_date",
  "quantity",
  "stock_unit",
  "availability",
  "mrp",
  "selling_price",
  "purchase_price",
  "ptr",
  "ptc",
  "price_unit",
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];

/** Optional fields a pharmacy may choose to disclose publicly (medicine name and availability are always shown). */
export const PUBLIC_FIELD_OPTIONS = [
  "generic_name",
  "brand_name",
  "manufacturer",
  "strength",
  "dosage_form",
  "pack_size",
  "batch_number",
  "expiry_date",
  "quantity",
  "mrp",
  "selling_price",
  "purchase_price",
  "ptr",
  "ptc",
] as const;
export type PublicField = (typeof PUBLIC_FIELD_OPTIONS)[number];

export const PRICE_FIELDS = ["mrp", "selling_price", "purchase_price", "ptr", "ptc"] as const;
export type PriceField = (typeof PRICE_FIELDS)[number];

export const AVAILABILITY_VALUES = ["in_stock", "low_stock", "out_of_stock", "unknown", "expired"] as const;
export type Availability = (typeof AVAILABILITY_VALUES)[number];

export const DRAFT_AVAILABILITY = ["auto", "in_stock", "low_stock", "out_of_stock"] as const;
export type DraftAvailability = (typeof DRAFT_AVAILABILITY)[number];

export const DOSAGE_FORMS = [
  "Tablet",
  "Capsule",
  "Syrup",
  "Suspension",
  "Injection",
  "Ointment",
  "Cream",
  "Gel",
  "Drops",
  "Inhaler",
  "Powder",
  "Sachet",
  "Solution",
  "Lotion",
  "Spray",
  "Suppository",
  "Device",
  "Other",
] as const;

/** Header synonyms seen in common Indian billing/inventory software exports. */
export const HEADER_SYNONYMS: Record<ImportField, string[]> = {
  name: ["medicine name", "item name", "product name", "drug name", "item", "product", "medicine", "name", "item description", "description", "particulars", "itemname", "productname"],
  generic_name: ["generic name", "generic", "composition", "salt", "salt composition", "content", "molecule", "contents"],
  brand_name: ["brand name", "brand"],
  manufacturer: ["manufacturer", "manufacturer name", "mfr", "mfr name", "mfg", "mfg name", "company", "company name", "marketed by", "mfg by", "mfr."],
  strength: ["strength", "potency", "dose"],
  dosage_form: ["dosage form", "form", "item type", "formulation"],
  pack_size: ["pack size", "pack", "packing", "pkg", "unit pack", "pack qty", "packsize", "pack."],
  batch_number: ["batch number", "batch no", "batch", "batch no.", "b.no", "bno", "lot", "lot no", "batchno"],
  expiry_date: ["expiry date", "expiry", "exp", "exp date", "exp.", "expiry dt", "exp dt", "exp. date", "expdate"],
  quantity: ["quantity", "qty", "stock", "closing stock", "current stock", "balance", "bal qty", "stock qty", "closing qty", "available qty", "cl. stock", "cl stock", "qty."],
  stock_unit: ["stock unit", "unit", "uom", "units"],
  availability: ["availability", "stock status", "status", "available"],
  mrp: ["mrp", "m.r.p", "m.r.p.", "mrp (rs)", "mrp rs"],
  selling_price: ["selling price", "sale price", "sale rate", "selling rate", "rate", "price", "patient price", "s.rate", "srate"],
  purchase_price: ["purchase price", "purchase rate", "pur rate", "pur. rate", "cost", "cost price", "p.rate", "prate", "landing cost", "landing price", "procurement price"],
  ptr: ["ptr", "price to retailer"],
  ptc: ["ptc", "price to consumer"],
  price_unit: ["price unit", "rate per", "price per", "per"],
};

export function normaliseHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Suggest a mapping {field: columnIndex} from file headers. Each column is used at most once. */
export function suggestColumnMapping(headers: string[]): Partial<Record<ImportField, number>> {
  const normalised = headers.map(normaliseHeader);
  const used = new Set<number>();
  const mapping: Partial<Record<ImportField, number>> = {};
  // Exact synonym matches first, in priority order of synonyms.
  for (const field of IMPORT_FIELDS) {
    for (const syn of HEADER_SYNONYMS[field]) {
      const idx = normalised.findIndex((h, i) => !used.has(i) && h === normaliseHeader(syn));
      if (idx >= 0) {
        mapping[field] = idx;
        used.add(idx);
        break;
      }
    }
  }
  return mapping;
}
