import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { serverEnv } from "@/lib/env";
import { publicSupabase } from "@/lib/supabase/public";

export type RateBucket = "login" | "import" | "export" | "upload";

/** Best-effort client IP. On Vercel the platform sets x-forwarded-for. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown").slice(0, 64);
}

/**
 * Database-backed fixed-window rate limit shared across serverless instances.
 * The stored key is an HMAC of the identifier, so neither raw IPs nor emails
 * are stored, and callers cannot forge another user's bucket key.
 * Fails closed: if the limiter cannot be reached the action is refused.
 */
export async function rateLimit(bucket: RateBucket, identifier: string): Promise<boolean> {
  const key = createHmac("sha256", serverEnv().RATE_LIMIT_SECRET).update(`${bucket}:${identifier}`).digest("hex");
  const { data, error } = await publicSupabase().rpc("rate_limit_hit", { p_bucket: bucket, p_key: key });
  if (error) {
    console.error("rate limiter unavailable", error.message);
    return false;
  }
  return data === true;
}
