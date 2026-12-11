import { parseRupeesToPaise } from "@/lib/money";
import type { DraftAvailability, ImportField } from "@/lib/inventory/fields";
import { excelSerialToISO } from "./xlsx-reader";

export type ColumnMapping = Partial<Record<ImportField, number>>;

/** Normalised, validated row. Keys match those read by the database import functions. */
export type ImportRowData = {
  name: string;
  generic_name: string | null;
  brand_name: string | null;
  manufacturer: string | null;
  strength: string | null;
  dosage_form: string | null;
  pack_size: string | null;
  batch_number: string | null;
  expiry_date: string | null;
  quantity: string | null;
  stock_unit: string | null;
  availability: DraftAvailability;
  mrp_paise: number | null;
  selling_price_paise: number | null;
  purchase_price_paise: number | null;
  ptr_paise: number | null;
  ptc_paise: number | null;
  price_unit: string | null;
};

export type NormaliseOptions = {
  pharmacyType: "retail" | "hospital";
  defaultPriceUnit?: string | null;
  defaultStockUnit?: string | null;
};

export type NormaliseResult = { data: ImportRowData | null; errors: string[]; warnings: string[] };

const TEXT_LIMITS: Record<string, number> = {
  name: 200, generic_name: 300, brand_name: 200, manufacturer: 200, strength: 100, dosage_form: 60,
  pack_size: 60, batch_number: 60, stock_unit: 40, price_unit: 60,
};

const FORMULA_START = /^[=+@\t\r]/;

/** Clean a text cell. Returns error string if the value is unsafe or too long. */
export function cleanText(value: string | undefined, field: string): { value: string | null; error?: string } {
  if (value === undefined) return { value: null };
  // Strip control characters, collapse whitespace.
   
  const v = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim();
  if (v === "") return { value: null };
  if (FORMULA_START.test(v)) return { value: null, error: `${label(field)} starts with a spreadsheet formula character (= + @)` };
  const max = TEXT_LIMITS[field] ?? 200;
  if (v.length > max) return { value: null, error: `${label(field)} is longer than ${max} characters` };
  return { value: v };
}

function label(field: string): string {
  return field.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function iso(y: number, m: number, d: number): string | null {
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > lastDayOfMonth(y, m)) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

const fullYear = (y: number) => (y < 100 ? 2000 + y : y);

/**
 * Parse an expiry date. Indian conventions: DD/MM/YYYY (day first).
 * Month-only expiries (e.g. "08/2027", "Aug-27") mean the last day of that month,
 * as printed on medicine packs.
 */
export function parseExpiry(input: string | undefined): { ok: true; value: string | null } | { ok: false; error: string } {
  const s = (input ?? "").trim();
  if (s === "") return { ok: true, value: null };
  let m: RegExpExecArray | null;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(s))) {
    const v = iso(Number(m[1]), Number(m[2]), Number(m[3]));
    return v ? { ok: true, value: v } : { ok: false, error: `Invalid expiry date "${s}"` };
  }
  if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(s))) {
    const v = iso(fullYear(Number(m[3])), Number(m[2]), Number(m[1]));
    return v ? { ok: true, value: v } : { ok: false, error: `Invalid expiry date "${s}" (expected DD/MM/YYYY)` };
  }
  if ((m = /^(\d{1,2})[-/.](\d{2}|\d{4})$/.exec(s))) {
    const y = fullYear(Number(m[2]));
    const mo = Number(m[1]);
    const v = mo >= 1 && mo <= 12 ? iso(y, mo, lastDayOfMonth(y, mo)) : null;
    return v ? { ok: true, value: v } : { ok: false, error: `Invalid expiry month "${s}" (expected MM/YYYY)` };
  }
  if ((m = /^(\d{4})[-/.](\d{1,2})$/.exec(s))) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const v = mo >= 1 && mo <= 12 ? iso(y, mo, lastDayOfMonth(y, mo)) : null;
    return v ? { ok: true, value: v } : { ok: false, error: `Invalid expiry month "${s}"` };
  }
  if ((m = /^([a-z]{3,4})[a-z]*[\s\-/.,']*(\d{2}|\d{4})$/i.exec(s))) {
    const mo = MONTHS[(m[1] ?? "").toLowerCase()] ?? MONTHS[(m[1] ?? "").toLowerCase().slice(0, 3)];
    if (mo) {
      const y = fullYear(Number(m[2]));
      const v = iso(y, mo, lastDayOfMonth(y, mo));
      if (v) return { ok: true, value: v };
    }
    return { ok: false, error: `Invalid expiry date "${s}"` };
  }
  if ((m = /^(\d{1,2})[\s\-/.]+([a-z]{3,9})[\s\-/.,']+(\d{2}|\d{4})$/i.exec(s))) {
    const mo = MONTHS[(m[2] ?? "").toLowerCase().slice(0, 3)];
    const v = mo ? iso(fullYear(Number(m[3])), mo, Number(m[1])) : null;
    return v ? { ok: true, value: v } : { ok: false, error: `Invalid expiry date "${s}"` };
  }
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    // Excel serial date written as a plain number.
    const v = excelSerialToISO(Number(s));
    if (v && v >= "2000-01-01" && v <= "2100-12-31") return { ok: true, value: v };
  }
  return { ok: false, error: `Unrecognised expiry date "${s}"` };
}

/** Quantity: non-negative, up to 3 decimals. Blank means "not reported" (never zero). */
export function parseQuantity(input: string | undefined): { ok: true; value: string | null } | { ok: false; error: string } {
  const s = (input ?? "").trim().replace(/,/g, "");
  if (s === "") return { ok: true, value: null };
  if (/^-/.test(s)) return { ok: false, error: "Quantity cannot be negative" };
  const m = /^(\d{1,9})(?:\.(\d+))?$/.exec(s);
  if (!m) return { ok: false, error: `Quantity "${input}" is not a number` };
  let fraction = m[2] ?? "";
  if (fraction.length > 3) {
    // Excel binary floating point noise, e.g. 12.000000000001
    if (fraction.length >= 9 && /^(\d{0,3}?)(0{6,}\d*|9{6,}\d*)$/.test(fraction)) {
      const exact = Number(`${m[1]}.${fraction}`);
      const rounded = Math.round(exact * 1000) / 1000;
      return { ok: true, value: trimDecimal(rounded.toFixed(3)) };
    }
    return { ok: false, error: `Quantity "${input}" has more than 3 decimal places` };
  }
  fraction = fraction.replace(/0+$/, "");
  const whole = String(Number(m[1]));
  if (Number(whole) > 100_000_000) return { ok: false, error: "Quantity is too large" };
  return { ok: true, value: fraction ? `${whole}.${fraction}` : whole };
}

function trimDecimal(s: string): string {
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
}

export function parseAvailability(input: string | undefined): { ok: true; value: DraftAvailability } | { ok: false; error: string } {
  const s = (input ?? "").trim().toLowerCase().replace(/[\s_-]+/g, " ");
  if (s === "" || s === "auto") return { ok: true, value: "auto" };
  if (["in stock", "available", "yes", "y", "true", "1", "instock"].includes(s)) return { ok: true, value: "in_stock" };
  if (["low", "low stock", "limited"].includes(s)) return { ok: true, value: "low_stock" };
  if (["out of stock", "out", "no", "n", "false", "0", "not available", "unavailable", "nil"].includes(s)) {
    return { ok: true, value: "out_of_stock" };
  }
  return { ok: false, error: `Unrecognised availability "${input}"` };
}

/** Same normalisation as private.norm() in the database. */
export function normKey(t: string | null | undefined): string {
  return (t ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

/** Same key as private.medicine_identity_key() + private.batch_key() in the database. */
export function rowIdentity(d: Pick<ImportRowData, "name" | "strength" | "manufacturer" | "pack_size" | "batch_number">): string {
  const batch = (d.batch_number ?? "").trim().replace(/\s+/g, "").toUpperCase();
  return [normKey(d.name), normKey(d.strength), normKey(d.manufacturer), normKey(d.pack_size), batch].join("|");
}

export function normaliseRow(cells: string[], mapping: ColumnMapping, opts: NormaliseOptions): NormaliseResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const cell = (f: ImportField) => (mapping[f] === undefined ? undefined : (cells[mapping[f] as number] ?? ""));
  const text = (f: ImportField) => {
    const r = cleanText(cell(f), f);
    if (r.error) errors.push(r.error);
    return r.value;
  };

  const name = text("name");
  if (!name) errors.push("Medicine name is missing");
  const data: Omit<ImportRowData, "name"> & { name: string | null } = {
    name,
    generic_name: text("generic_name"),
    brand_name: text("brand_name"),
    manufacturer: text("manufacturer"),
    strength: text("strength"),
    dosage_form: text("dosage_form"),
    pack_size: text("pack_size"),
    batch_number: text("batch_number"),
    expiry_date: null,
    quantity: null,
    stock_unit: text("stock_unit") ?? (opts.defaultStockUnit?.trim() || null),
    availability: "auto",
    mrp_paise: null,
    selling_price_paise: null,
    purchase_price_paise: null,
    ptr_paise: null,
    ptc_paise: null,
    price_unit: text("price_unit") ?? (opts.defaultPriceUnit?.trim() || null),
  };

  const exp = parseExpiry(cell("expiry_date"));
  if (exp.ok) data.expiry_date = exp.value;
  else errors.push(exp.error);

  const qty = parseQuantity(cell("quantity"));
  if (qty.ok) data.quantity = qty.value;
  else errors.push(qty.error);

  const av = parseAvailability(cell("availability"));
  if (av.ok) data.availability = av.value;
  else errors.push(av.error);

  const money: Array<[ImportField, keyof ImportRowData, string]> = [
    ["mrp", "mrp_paise", "MRP"],
    ["selling_price", "selling_price_paise", "Selling price"],
    ["purchase_price", "purchase_price_paise", "Purchase price"],
    ["ptr", "ptr_paise", "PTR"],
    ["ptc", "ptc_paise", "PTC"],
  ];
  for (const [field, key, title] of money) {
    const r = parseRupeesToPaise(cell(field));
    if (!r.ok) errors.push(`${title}: ${r.error}`);
    else {
      (data as Record<string, unknown>)[key] = r.paise;
      if (r.rounded) warnings.push(`${title} was rounded to the nearest paisa`);
    }
  }

  // Comparable units: purchase and selling prices are only meaningful against the same unit.
  const hasUnitPrices = [data.selling_price_paise, data.purchase_price_paise, data.ptr_paise, data.ptc_paise].some((v) => v !== null);
  if (hasUnitPrices && !data.price_unit) {
    if (opts.pharmacyType === "hospital") errors.push("Price unit is required when purchase/selling prices are given (e.g. \"per strip of 10\")");
    else warnings.push("Price unit is missing");
  }
  if (data.mrp_paise !== null && data.selling_price_paise !== null && data.selling_price_paise > data.mrp_paise) {
    warnings.push("Selling price is higher than MRP");
  }
  if (data.mrp_paise !== null && data.purchase_price_paise !== null && data.purchase_price_paise > data.mrp_paise) {
    warnings.push("Purchase price is higher than MRP");
  }
  if (data.expiry_date && data.expiry_date < new Date().toISOString().slice(0, 10)) {
    warnings.push("Batch has already expired (it will be shown as expired, not available)");
  }

  if (errors.length > 0 || !name) return { data: null, errors, warnings };
  return { data: data as ImportRowData, errors, warnings };
}

export type ValidatedRow = {
  rowNumber: number;
  raw: string[];
  data: ImportRowData | null;
  status: "valid" | "invalid" | "duplicate";
  messages: string[];
};

/** Validate all rows and flag duplicates (same medicine identity + batch appearing again). */
export function validateRows(rows: Array<{ line: number; cells: string[] }>, mapping: ColumnMapping, opts: NormaliseOptions): ValidatedRow[] {
  const seen = new Map<string, number>();
  return rows.map(({ line, cells }) => {
    const r = normaliseRow(cells, mapping, opts);
    if (!r.data) {
      return { rowNumber: line, raw: cells, data: null, status: "invalid", messages: r.errors };
    }
    const key = rowIdentity(r.data);
    const first = seen.get(key);
    if (first !== undefined) {
      return {
        rowNumber: line,
        raw: cells,
        data: r.data,
        status: "duplicate",
        messages: [`Duplicate of row ${first} (same medicine, strength, manufacturer, pack and batch)`],
      };
    }
    seen.set(key, line);
    return { rowNumber: line, raw: cells, data: r.data, status: "valid", messages: r.warnings.map((w) => `Warning: ${w}`) };
  });
}
