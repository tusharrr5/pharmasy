import { z } from "zod";
import { DRAFT_AVAILABILITY, PUBLIC_FIELD_OPTIONS } from "@/lib/inventory/fields";
import { checkbox, optDate, optText, reqText, rupees, safeText } from "./common";

const quantity = z
  .string()
  .optional()
  .transform((v) => (v ?? "").trim().replace(/,/g, ""))
  .refine((v) => v === "" || /^\d{1,9}(\.\d{1,3})?$/.test(v), "Enter a number (up to 3 decimals), or leave blank")
  .transform((v) => (v === "" ? null : v));

export const medicineSchema = z
  .object({
    name: safeText(reqText(200)),
    generic_name: safeText(optText(300)),
    brand_name: safeText(optText(200)),
    manufacturer: safeText(optText(200)),
    strength: safeText(optText(100)),
    dosage_form: safeText(optText(60)),
    pack_size: safeText(optText(60)),
    batch_number: safeText(optText(60)),
    expiry_date: optDate,
    quantity,
    stock_unit: safeText(optText(40)),
    availability: z.enum(DRAFT_AVAILABILITY).default("auto"),
    mrp: rupees,
    selling_price: rupees,
    purchase_price: rupees,
    ptr: rupees,
    ptc: rupees,
    price_unit: safeText(optText(60)),
  })
  .superRefine((v, ctx) => {
    const unitPrices = [v.selling_price, v.purchase_price, v.ptr, v.ptc].some((p) => p !== null);
    if (unitPrices && !v.price_unit) {
      ctx.addIssue({ code: "custom", path: ["price_unit"], message: "Price unit is required when prices are entered (e.g. per strip of 10)" });
    }
  });
export type MedicineInput = z.input<typeof medicineSchema>;
export type MedicineValues = z.output<typeof medicineSchema>;

export const licenceSchema = z
  .object({
    licence_number: reqText(100, 2),
    licence_type: optText(120),
    holder_name: reqText(200, 2),
    issue_date: optDate,
    valid_until: optDate,
    retention_details: optText(500),
    status: z.enum(["active", "renewal_applied", "expired", "suspended", "cancelled", "superseded"]),
    licensing_authority: optText(200),
    display_order: z.coerce.number().int().min(0).max(999).default(0),
    confirm: checkbox.refine((v) => v, "Please tick the confirmation box"),
  })
  .refine((v) => !v.issue_date || !v.valid_until || v.valid_until >= v.issue_date, {
    path: ["valid_until"],
    message: "Valid-until date must be after the issue date",
  });

/** Basic guard against accidentally typing Aadhaar (12 digits) or PAN into public fields. */
const noIdentityNumbers = (v: string | null) =>
  v === null || (!/\b\d{4}\s?\d{4}\s?\d{4}\b/.test(v) && !/\b[A-Z]{5}\d{4}[A-Z]\b/i.test(v));

export const pharmacistSchema = z.object({
  full_name: reqText(200, 2).refine(noIdentityNumbers, "Do not enter Aadhaar or PAN numbers"),
  registration_number: reqText(100, 2).refine(noIdentityNumbers, "This looks like an Aadhaar/PAN number, not a pharmacist registration number"),
  council_name: optText(200),
  qualification: optText(200).refine(noIdentityNumbers, "Do not enter Aadhaar or PAN numbers"),
  photo_taken_on: optDate,
  appointed_on: optDate,
  is_primary: checkbox,
  display_order: z.coerce.number().int().min(0).max(999).default(0),
  confirm: checkbox.refine((v) => v, "Please tick the confirmation box"),
});

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");

export const businessHoursSchema = z
  .array(z.object({ day: z.number().int().min(0).max(6), open: hhmm, close: hhmm, closed: z.boolean() }))
  .max(7)
  .refine((rows) => new Set(rows.map((r) => r.day)).size === rows.length, "Each day may appear once");

export const pharmacySettingsSchema = z.object({
  legal_name: reqText(200, 2),
  display_name: optText(200),
  pharmacy_type: z.enum(["retail", "hospital"]),
  institution_name: optText(200),
  address_line1: reqText(300, 3),
  address_line2: optText(300),
  locality: optText(120),
  city: reqText(120, 2),
  district: reqText(120, 2),
  state: reqText(120, 2),
  pin_code: z.string().trim().regex(/^[1-9][0-9]{5}$/, "Enter a 6-digit PIN code"),
  phone: z.string().trim().regex(/^([0-9+() -]{6,20})?$/, "Enter a valid phone number").transform((v) => v || null),
  alternate_phone: z.string().trim().regex(/^([0-9+() -]{6,20})?$/, "Enter a valid phone number").transform((v) => v || null),
  email: z.union([z.literal(""), z.email("Enter a valid email")]).transform((v) => v || null),
  maps_url: z
    .union([z.literal(""), z.url().refine((u) => u.startsWith("https://"), "Must start with https://")])
    .transform((v) => v || null),
  website_url: z
    .union([z.literal(""), z.url().refine((u) => /^https?:\/\//.test(u), "Must start with https://")])
    .transform((v) => v || null),
  brand_primary: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a colour"),
  brand_secondary: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a colour"),
  hours_note: optText(300),
  default_language: z.enum(["en", "hi"]),
  is_published: checkbox,
  business_hours: z
    .string()
    .default("[]")
    .transform((s, ctx) => {
      try {
        return JSON.parse(s) as unknown;
      } catch {
        ctx.addIssue({ code: "custom", message: "Invalid business hours" });
        return z.NEVER;
      }
    })
    .pipe(businessHoursSchema),
  confirm: checkbox.refine((v) => v, "Please tick the confirmation box"),
});

export const disclosureSettingsSchema = z.object({
  public_inventory_fields: z.array(z.enum(PUBLIC_FIELD_OPTIONS)).max(PUBLIC_FIELD_OPTIONS.length),
  low_stock_threshold: z.coerce.number().int().min(0).max(100000),
  near_expiry_days: z.coerce.number().int().min(0).max(365),
  show_price_list: checkbox,
  price_list_note: optText(1000),
  disclosure_note: optText(2000),
  reminders_enabled: checkbox,
  update_interval_days: z.coerce.number().int().min(1).max(31),
  reminder_weekday: z.coerce.number().int().min(0).max(6),
  notify_emails: z
    .string()
    .max(1500)
    .transform((s) => s.split(/[,;\s]+/).map((e) => e.trim()).filter(Boolean))
    .pipe(z.array(z.email("One of the email addresses is invalid")).max(5, "Up to 5 email addresses")),
});

export const confirmationSchema = z.object({
  confirmation: reqText(1000, 10),
  confirmed: checkbox.refine((v) => v, "Please tick the confirmation box"),
  notes: optText(1000),
});

export const loginSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(200),
});
