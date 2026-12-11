import { IMPORT_FIELDS, type ImportField, suggestColumnMapping } from "@/lib/inventory/fields";
import type { ColumnMapping } from "./normalize";

/** Saved mapping is stored by header text so it survives column reordering. */
export type SavedMapping = Partial<Record<ImportField, string>>;

export function mappingFromSaved(headers: string[], saved: unknown): ColumnMapping | null {
  if (!saved || typeof saved !== "object") return null;
  const out: ColumnMapping = {};
  const lower = headers.map((h) => h.trim().toLowerCase());
  for (const field of IMPORT_FIELDS) {
    const header = (saved as Record<string, unknown>)[field];
    if (typeof header !== "string") continue;
    const idx = lower.indexOf(header.trim().toLowerCase());
    if (idx < 0) return null; // the file layout changed; fall back to suggestions
    out[field] = idx;
  }
  return out.name === undefined ? null : out;
}

export function initialMapping(headers: string[], saved: unknown): ColumnMapping {
  return mappingFromSaved(headers, saved) ?? suggestColumnMapping(headers);
}

export function savedFromMapping(headers: string[], mapping: ColumnMapping): SavedMapping {
  const out: SavedMapping = {};
  for (const [field, idx] of Object.entries(mapping)) {
    const h = headers[idx as number];
    if (h !== undefined) out[field as ImportField] = h;
  }
  return out;
}

/** Parse mapping from form data: fields named map_<field> with a column index or "". */
export function mappingFromForm(fd: FormData, columnCount: number): ColumnMapping {
  const out: ColumnMapping = {};
  const used = new Set<number>();
  for (const field of IMPORT_FIELDS) {
    const v = fd.get(`map_${field}`);
    if (typeof v !== "string" || v === "") continue;
    const idx = Number.parseInt(v, 10);
    if (!Number.isInteger(idx) || idx < 0 || idx >= columnCount || used.has(idx)) continue;
    out[field] = idx;
    used.add(idx);
  }
  return out;
}
