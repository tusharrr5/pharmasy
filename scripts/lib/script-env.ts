import { existsSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Load .env.local / .env for operator scripts (Next.js does this for the app itself). */
export function loadEnv() {
  for (const f of [".env.local", ".env"]) {
    if (existsSync(f)) process.loadEnvFile(f);
  }
}

export function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`Missing environment variable ${name}. See .env.example.`);
    process.exit(1);
  }
  return v;
}

export function isLocalUrl(url: string): boolean {
  const host = new URL(url).hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host.endsWith(".localhost");
}

export function serviceClient(): SupabaseClient {
  return createClient(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function userClient(email: string, password: string): Promise<SupabaseClient> {
  const c = createClient(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`Sign-in failed for ${email}: ${error.message}`);
  return c;
}

/** Create the auth user, or reset its password if it already exists. Returns the user id. */
export async function ensureUser(admin: SupabaseClient, email: string, password: string): Promise<string> {
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (!created.error && created.data.user) return created.data.user.id;
  for (let page = 1; page < 50; page++) {
    const list = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (list.error) throw list.error;
    const u = list.data.users.find((x) => x.email?.toLowerCase() === email.toLowerCase());
    if (u) {
      const upd = await admin.auth.admin.updateUserById(u.id, { password, email_confirm: true });
      if (upd.error) throw upd.error;
      return u.id;
    }
    if (list.data.users.length < 200) break;
  }
  throw new Error(`Could not create or find user ${email}: ${created.error?.message}`);
}

/** Random password that satisfies the auth policy (upper, lower, digit, >= 12 chars). */
export function generatePassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  const base = Buffer.from(bytes).toString("base64url").replace(/[-_]/g, "x");
  return `${base}Aa1`;
}

/**
 * Ask the running app to expire cached public pages for these pharmacies (POST /api/revalidate).
 * Needed after changing data outside the app; best-effort, because an app that is not running has
 * nothing cached. Target: APP_URL, else NEXT_PUBLIC_SITE_URL. Auth: CRON_SECRET.
 */
export async function expireAppCache(slugs: string[], opts: { domains?: boolean } = {}): Promise<void> {
  const base = process.env.APP_URL ?? process.env.NEXT_PUBLIC_SITE_URL;
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) {
    console.warn("Note: APP_URL/NEXT_PUBLIC_SITE_URL or CRON_SECRET not set; public pages may show cached data for up to 5 minutes.");
    return;
  }
  try {
    const res = await fetch(new URL("/api/revalidate", base), {
      method: "POST",
      headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
      body: JSON.stringify({ slugs, domains: opts.domains ?? false }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    console.log(`Expired cached public pages on ${new URL(base).origin} for: ${slugs.join(", ")}`);
  } catch (e) {
    console.warn(`Note: could not reach ${new URL(base).origin} to expire cached pages (${e instanceof Error ? e.message : e}). If the app is running, public pages may show old data for up to 5 minutes.`);
  }
}
