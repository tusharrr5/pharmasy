import "server-only";
import type { AdminContext } from "@/lib/auth";
import { currentOrigin } from "@/lib/tenant";

/**
 * Public URL printed on QR codes: the pharmacy's configured website address,
 * else its primary domain, else the host the admin is using right now.
 */
export async function publicSiteUrl(ctx: AdminContext): Promise<string> {
  if (ctx.pharmacy.website_url) return ctx.pharmacy.website_url.replace(/\/+$/, "") + "/";
  const { data } = await ctx.supabase
    .from("pharmacy_domains")
    .select("hostname, is_primary")
    .eq("pharmacy_id", ctx.pharmacy.id)
    .order("is_primary", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (data?.hostname) {
    const host = data.hostname as string;
    const local = host === "localhost" || host.endsWith(".localhost") || host.startsWith("localhost:") || /\.localhost:\d+$/.test(host);
    return `${local ? "http" : "https"}://${host}/`;
  }
  return `${await currentOrigin()}/`;
}
