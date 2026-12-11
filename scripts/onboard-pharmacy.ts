/**
 * Onboard a real pharmacy (operator tool; uses the service role key, so run it
 * only from a trusted machine — never from the browser or CI logs).
 *
 *   npm run onboard -- --config onboarding/my-pharmacy.json
 *
 * The JSON file (see onboarding/example-pharmacy.json) holds the pharmacy's
 * public details, domains and the owner's email. The owner receives NO password
 * from this script: an invitation / password-setup link is generated and
 * printed so the operator can deliver it securely. The site is created
 * UNPUBLISHED; the owner reviews the details and publishes it from /admin.
 */
import { readFileSync } from "node:fs";
import { z } from "zod";
import { loadEnv, requireEnv, serviceClient, expireAppCache } from "./lib/script-env";

loadEnv();

const schema = z.object({
  slug: z.string().regex(/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/),
  legal_name: z.string().min(2).max(200),
  display_name: z.string().max(200).optional(),
  pharmacy_type: z.enum(["retail", "hospital"]),
  institution_name: z.string().max(200).optional(),
  address_line1: z.string().min(3).max(300),
  address_line2: z.string().max(300).optional(),
  locality: z.string().max(120).optional(),
  city: z.string().min(2).max(120),
  district: z.string().min(2).max(120),
  pin_code: z.string().regex(/^[1-9][0-9]{5}$/),
  phone: z.string().regex(/^[0-9+() -]{6,20}$/).optional(),
  email: z.email().optional(),
  website_url: z.url().optional(),
  domains: z.array(z.string().regex(/^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/)).default([]),
  owner: z.object({ email: z.email(), display_name: z.string().min(1).max(120) }),
  managers: z.array(z.object({ email: z.email(), display_name: z.string().min(1).max(120), role: z.enum(["manager", "staff"]) })).default([]),
});

async function inviteOrLink(admin: ReturnType<typeof serviceClient>, email: string, redirectTo: string) {
  // generateLink returns a one-time link without sending email (works without SMTP).
  // The link points at our own /admin/accept page, which verifies the hashed token on a button press.
  const acceptUrl = (hash: string, type: string) => `${redirectTo}?token_hash=${encodeURIComponent(hash)}&type=${type}`;
  const invite = await admin.auth.admin.generateLink({ type: "invite", email });
  if (!invite.error && invite.data.user) return { userId: invite.data.user.id, link: acceptUrl(invite.data.properties.hashed_token, "invite") };
  const recovery = await admin.auth.admin.generateLink({ type: "recovery", email });
  if (recovery.error || !recovery.data.user) throw new Error(`Could not create user ${email}: ${invite.error?.message ?? recovery.error?.message}`);
  return { userId: recovery.data.user.id, link: acceptUrl(recovery.data.properties.hashed_token, "recovery") };
}

async function main() {
  const i = process.argv.indexOf("--config");
  const file = i > 0 ? process.argv[i + 1] : undefined;
  if (!file) {
    console.error("Usage: npm run onboard -- --config onboarding/<pharmacy>.json");
    process.exit(1);
  }
  const cfg = schema.parse(JSON.parse(readFileSync(file, "utf8")));
  requireEnv("SUPABASE_SERVICE_ROLE_KEY");
  const admin = serviceClient();

  const exists = await admin.from("pharmacies").select("id").eq("slug", cfg.slug).maybeSingle();
  if (exists.data) throw new Error(`A pharmacy with slug "${cfg.slug}" already exists.`);

  const { domains, owner, managers, ...profile } = cfg;
  const ph = await admin.from("pharmacies").insert({ ...profile, state: "Uttar Pradesh", is_demo: false, is_published: false }).select("id").single();
  if (ph.error) throw ph.error;
  const pharmacyId = ph.data.id as string;

  if (domains.length) {
    const d = await admin.from("pharmacy_domains").insert(domains.map((hostname, idx) => ({ pharmacy_id: pharmacyId, hostname, is_primary: idx === 0 })));
    if (d.error) throw d.error;
  }

  const base = cfg.website_url ?? (domains[0] ? `https://${domains[0]}` : requireEnv("NEXT_PUBLIC_SITE_URL"));
  const redirectTo = `${base.replace(/\/+$/, "")}/admin/accept`;
  console.log(`Created pharmacy ${cfg.slug} (${pharmacyId}) — UNPUBLISHED.`);
  for (const m of [{ ...owner, role: "owner" as const }, ...managers]) {
    const { userId, link } = await inviteOrLink(admin, m.email, redirectTo);
    const mem = await admin.from("pharmacy_users").insert({ pharmacy_id: pharmacyId, user_id: userId, role: m.role, display_name: m.display_name });
    if (mem.error) throw mem.error;
    console.log(`\n${m.role}: ${m.email}\n  One-time password setup link (deliver privately, expires): ${link}`);
  }
  await expireAppCache([cfg.slug], { domains: domains.length > 0 });
  console.log(`\nNext: the owner opens the link, sets a password, completes licence/pharmacist details, uploads stock, publishes, and switches the website to published in Settings.`);
}

main().catch((e) => {
  console.error("Onboarding failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
