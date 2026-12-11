/** Row types for the tables and views the application reads. Kept in sync with supabase/migrations. */

export type PharmacyType = "retail" | "hospital";
export type MemberRole = "owner" | "manager" | "staff";

export type BusinessHour = { day: number; open: string; close: string; closed: boolean };

export type PublicPharmacyProfile = {
  id: string;
  slug: string;
  legal_name: string;
  display_name: string | null;
  pharmacy_type: PharmacyType;
  institution_name: string | null;
  address_line1: string;
  address_line2: string | null;
  locality: string | null;
  city: string;
  district: string;
  state: string;
  pin_code: string;
  phone: string | null;
  alternate_phone: string | null;
  email: string | null;
  maps_url: string | null;
  website_url: string | null;
  logo_path: string | null;
  brand_primary: string;
  brand_secondary: string;
  business_hours: BusinessHour[];
  hours_note: string | null;
  default_language: "en" | "hi";
  is_demo: boolean;
  update_interval_days: number;
  public_inventory_fields: string[];
  show_price_list: boolean;
  price_list_note: string | null;
  disclosure_note: string | null;
  stock_last_confirmed_at: string | null;
  stock_last_confirmation_kind: "publication" | "reconfirmation" | "restore" | null;
  stock_data_published_at: string | null;
  stock_record_count: number;
  profile_updated_at: string;
  /** Optional per-pharmacy hero image (public-assets bucket); a bundled image is used otherwise. */
  hero_image_path: string | null;
  /** Days before expiry at which stock is shown as "near expiry". */
  near_expiry_days: number;
};

export type PublicLicence = {
  id: string;
  pharmacy_id: string;
  licence_number: string;
  licence_type: string | null;
  holder_name: string;
  issue_date: string | null;
  valid_until: string | null;
  retention_details: string | null;
  status: string;
  licensing_authority: string | null;
  display_order: number;
  updated_at: string;
  document_id: string | null;
  document_title: string | null;
};

export type PublicPharmacist = {
  id: string;
  pharmacy_id: string;
  full_name: string;
  registration_number: string;
  council_name: string | null;
  qualification: string | null;
  photo_path: string | null;
  photo_taken_on: string | null;
  is_primary: boolean;
  display_order: number;
  updated_at: string;
};

export type PublicDocument = {
  id: string;
  pharmacy_id: string;
  kind: "licence" | "price_list" | "other";
  title: string;
  mime_type: string;
  size_bytes: number;
  storage_path: string;
  updated_at: string;
};

export type PublicInventoryRow = {
  id: string;
  medicine_name: string;
  generic_name: string | null;
  brand_name: string | null;
  manufacturer: string | null;
  strength: string | null;
  dosage_form: string | null;
  pack_size: string | null;
  batch_number: string | null;
  expiry_date: string | null;
  quantity: string | number | null;
  stock_unit: string | null;
  availability: "in_stock" | "low_stock" | "out_of_stock" | "unknown" | "expired";
  mrp_paise: number | null;
  selling_price_paise: number | null;
  purchase_price_paise: number | null;
  ptr_paise: number | null;
  ptc_paise: number | null;
  price_unit: string | null;
  total_count?: number;
};

export type PharmacyRow = Omit<
  PublicPharmacyProfile,
  | "update_interval_days"
  | "public_inventory_fields"
  | "show_price_list"
  | "price_list_note"
  | "disclosure_note"
  | "stock_last_confirmed_at"
  | "stock_last_confirmation_kind"
  | "stock_data_published_at"
  | "stock_record_count"
  | "profile_updated_at"
  | "near_expiry_days"
> & {
  is_published: boolean;
  current_snapshot_id: string | null;
  draft_revision: number;
  published_revision: number;
  created_at: string;
  updated_at: string;
};

export type DashboardStats = {
  draft_total: number;
  draft_in_stock: number;
  draft_out_of_stock: number;
  draft_unknown: number;
  published_total: number;
  published_in_stock: number;
  published_out_of_stock: number;
  last_confirmed_at: string | null;
  last_confirmation_kind: string | null;
  last_data_published_at: string | null;
  last_publication_at: string | null;
  has_unpublished_changes: boolean;
  update_interval_days: number;
  archived_medicines: number;
};

export type PublishPreview = {
  draft_count: number;
  published_count: number;
  added: number;
  removed: number;
  changed: number;
  in_stock: number;
  low_stock: number;
  out_of_stock: number;
  unknown: number;
  expired: number;
  missing_mrp: number;
  missing_price_unit: number;
  purchase_above_mrp: number;
  selling_above_mrp: number;
  has_unpublished_changes: boolean;
  draft_revision: number;
  current_snapshot_id: string | null;
};
