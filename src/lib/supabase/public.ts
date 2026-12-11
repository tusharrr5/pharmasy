import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";

let client: SupabaseClient | null = null;

/**
 * Cookie-less anonymous client for reading the public disclosure views.
 * Safe to use inside cached functions because it carries no user session.
 */
export function publicSupabase(): SupabaseClient {
  if (client) return client;
  const env = publicEnv();
  client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { "x-client-info": "up-pharmacy-public" } },
  });
  return client;
}

export function publicStorageUrl(bucket: "public-assets", path: string | null | undefined): string | null {
  if (!path) return null;
  const env = publicEnv();
  const safe = path.split("/").map(encodeURIComponent).join("/");
  return `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${bucket}/${safe}`;
}
