import { normKey } from "@/lib/import/normalize";

/** Same as private.medicine_identity_key() in the database. */
export function medicineIdentityKey(m: { name: string; strength: string | null; manufacturer: string | null; pack_size: string | null }): string {
  return [normKey(m.name), normKey(m.strength), normKey(m.manufacturer), normKey(m.pack_size)].join("|");
}

/** Escape LIKE wildcards in user search text. */
export function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}
