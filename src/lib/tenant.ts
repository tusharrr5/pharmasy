import "server-only";
import { unstable_cache } from "next/cache";
import { headers } from "next/headers";
import { cache } from "react";
import { publicSupabase } from "@/lib/supabase/public";

const SLUG_RE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

export const DOMAINS_TAG = "pharmacy-domains";
export const pharmacyTag = (slug: string) => `pharmacy:${slug}`;

const lookupDomain = unstable_cache(
  async (host: string): Promise<string | null> => {
    const { data, error } = await publicSupabase().from("public_pharmacy_domains").select("slug").eq("hostname", host).maybeSingle();
    if (error) throw new Error(`Domain lookup failed: ${error.message}`);
    return (data?.slug as string | undefined) ?? null;
  },
  ["domain-lookup"],
  { tags: [DOMAINS_TAG], revalidate: 300 },
);

/**
 * Resolve which pharmacy a request is for:
 *   1. exact custom domain match (pharmacy_domains)
 *   2. "<slug>.<ROOT_DOMAIN>" subdomain
 *   3. DEFAULT_PHARMACY_SLUG (single-pharmacy deployments)
 */
export async function resolveSlugForHost(rawHost: string | null): Promise<string | null> {
  const host = (rawHost ?? "").toLowerCase().trim();
  const valid = /^[a-z0-9.-]+(:\d{1,5})?$/.test(host);
  if (valid && host) {
    const hostname = host.replace(/:\d+$/, "");
    const exact = (await lookupDomain(host)) ?? (hostname !== host ? await lookupDomain(hostname) : null);
    if (exact) return exact;
    const root = (process.env.ROOT_DOMAIN ?? "").toLowerCase();
    if (root && hostname.endsWith(`.${root}`)) {
      const sub = hostname.slice(0, -(root.length + 1));
      if (SLUG_RE.test(sub) && sub !== "www") return sub;
    }
  }
  const fallback = process.env.DEFAULT_PHARMACY_SLUG;
  return fallback && SLUG_RE.test(fallback) ? fallback : null;
}

/** The pharmacy slug for the current request (memoised per request). */
export const currentSlug = cache(async (): Promise<string | null> => {
  const h = await headers();
  return resolveSlugForHost(h.get("host"));
});

/** Absolute origin of the current request, e.g. https://sharma.example.in */
export async function currentOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("host") ?? "localhost";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.includes(".localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
