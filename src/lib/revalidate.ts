import "server-only";
import { updateTag } from "next/cache";
import { DOMAINS_TAG, pharmacyTag } from "@/lib/tenant";

/** Expire cached public pages for a pharmacy immediately (server actions only). */
export function expirePublicCache(slug: string, opts: { domains?: boolean } = {}) {
  updateTag(pharmacyTag(slug));
  if (opts.domains) updateTag(DOMAINS_TAG);
}
