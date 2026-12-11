import { z } from "zod";

const AVAILABILITY_FILTERS = ["available", "in_stock", "low_stock", "out_of_stock", "unknown", "expired"] as const;
/** Expiry status filter (separate from availability). */
const EXPIRY_FILTERS = ["valid", "near", "expired", "none"] as const;

export const inventorySearchSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  mfr: z.string().trim().max(200).optional().catch(undefined),
  av: z.enum(AVAILABILITY_FILTERS).optional().catch(undefined),
  ex: z.enum(EXPIRY_FILTERS).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
  view: z.enum(["print"]).optional().catch(undefined),
});

export type InventorySearch = z.infer<typeof inventorySearchSchema>;

export function parseInventorySearch(sp: Record<string, string | string[] | undefined>): InventorySearch {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return inventorySearchSchema.parse({
    q: first(sp.q) || undefined,
    mfr: first(sp.mfr) || undefined,
    av: first(sp.av) || undefined,
    ex: first(sp.ex) || undefined,
    page: first(sp.page) ?? 1,
    view: first(sp.view) || undefined,
  });
}

export { AVAILABILITY_FILTERS, EXPIRY_FILTERS };
