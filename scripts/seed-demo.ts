/**
 * Seed the FICTIONAL demo pharmacies.
 *
 *   DEMO_MODE=true npm run seed:demo              # retail + hospital demo
 *   DEMO_MODE=true npm run seed:demo -- --load-test   # also a 10,000-record pharmacy
 *
 * Safety: refuses to run unless DEMO_MODE=true, and refuses in production
 * (NODE_ENV/VERCEL_ENV=production). Against a non-local Supabase project it
 * additionally requires ALLOW_REMOTE_DEMO_SEED=true (e.g. a staging project).
 * Existing demo pharmacies (is_demo = true) are deleted and recreated; a
 * non-demo pharmacy with the same slug is never touched.
 * Generated logins are written to .demo-credentials.local (git-ignored).
 */
import { writeFileSync } from "node:fs";
import type { SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { demoMedicines, svgAvatar, svgLogo } from "./lib/demo-data";
import { ensureUser, generatePassword, isLocalUrl, loadEnv, requireEnv, serviceClient, userClient, expireAppCache } from "./lib/script-env";

loadEnv();

function guard() {
  if (process.env.DEMO_MODE !== "true") {
    console.error("Refusing to seed: set DEMO_MODE=true to seed fictional demo data.");
    process.exit(1);
  }
  if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production") {
    console.error("Refusing to seed demo data in a production environment.");
    process.exit(1);
  }
  const url = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
  if (!isLocalUrl(url) && process.env.ALLOW_REMOTE_DEMO_SEED !== "true") {
    console.error(`Refusing to seed remote project ${new URL(url).host}. Set ALLOW_REMOTE_DEMO_SEED=true for a staging project.`);
    process.exit(1);
  }
}

type DemoPharmacy = {
  slug: string;
  type: "retail" | "hospital";
  legal_name: string;
  institution_name?: string;
  initials: string;
  colour: string;
  address_line1: string;
  locality: string;
  city: string;
  district: string;
  pin_code: string;
  phone: string;
  publicFields: string[];
  licences: Array<{ licence_number: string; licence_type: string; holder_name: string; issue_date: string; valid_until: string; licensing_authority: string }>;
  pharmacist: { full_name: string; registration_number: string; qualification: string };
  team: Array<{ role: "owner" | "manager" | "staff"; email: string; display_name: string }>;
  medicines?: number;
};

const port = process.env.DEMO_PORT ?? "3000";

const PHARMACIES: DemoPharmacy[] = [
  {
    slug: "sharma-demo",
    type: "retail",
    legal_name: "Sharma Medical Store — Demo",
    initials: "SM",
    colour: "#104B38",
    address_line1: "Shop 00, Demo Market (fictional address)",
    locality: "Raj Nagar",
    city: "Ghaziabad",
    district: "Ghaziabad",
    pin_code: "201001",
    phone: "0120 000 0000",
    publicFields: ["generic_name", "brand_name", "manufacturer", "strength", "dosage_form", "pack_size", "batch_number", "expiry_date", "quantity", "mrp"],
    licences: [
      { licence_number: "DEMO-UP-GZB-20B-000000", licence_type: "Form 20B (retail) — DEMO", holder_name: "Demo Licence Holder (fictional)", issue_date: "2024-04-01", valid_until: "2029-03-31", licensing_authority: "Demo Licensing Authority (fictional)" },
      { licence_number: "DEMO-UP-GZB-21B-000000", licence_type: "Form 21B (retail) — DEMO", holder_name: "Demo Licence Holder (fictional)", issue_date: "2024-04-01", valid_until: "2029-03-31", licensing_authority: "Demo Licensing Authority (fictional)" },
    ],
    pharmacist: { full_name: "Demo Pharmacist (fictional)", registration_number: "DEMO-REG-00000", qualification: "D.Pharm (demo)" },
    team: [
      { role: "owner", email: "sharma.owner@example.com", display_name: "Demo Owner" },
      { role: "manager", email: "sharma.manager@example.com", display_name: "Demo Manager" },
      { role: "staff", email: "sharma.staff@example.com", display_name: "Demo Staff" },
    ],
  },
  {
    slug: "hospital-demo",
    type: "hospital",
    legal_name: "City Care Hospital Pharmacy — Demo",
    institution_name: "City Care Hospital (fictional)",
    initials: "CC",
    colour: "#0E5A6B",
    address_line1: "Ground Floor, Demo Hospital Building (fictional address)",
    locality: "Vaishali",
    city: "Ghaziabad",
    district: "Ghaziabad",
    pin_code: "201010",
    phone: "0120 000 0001",
    publicFields: ["generic_name", "brand_name", "manufacturer", "strength", "dosage_form", "pack_size", "quantity", "mrp", "selling_price", "purchase_price"],
    licences: [
      { licence_number: "DEMO-UP-GZB-HOSP-000000", licence_type: "Form 20 / 21 (hospital pharmacy) — DEMO", holder_name: "Demo Hospital Trust (fictional)", issue_date: "2023-07-01", valid_until: "2028-06-30", licensing_authority: "Demo Licensing Authority (fictional)" },
    ],
    pharmacist: { full_name: "Demo Hospital Pharmacist (fictional)", registration_number: "DEMO-REG-00001", qualification: "B.Pharm (demo)" },
    team: [{ role: "owner", email: "hospital.owner@example.com", display_name: "Demo Hospital Owner" }],
  },
];

const LOAD_TEST: DemoPharmacy = {
  ...PHARMACIES[0]!,
  slug: "loadtest-demo",
  legal_name: "Load Test Pharmacy — Demo",
  initials: "LT",
  licences: [{ ...PHARMACIES[0]!.licences[0]!, licence_number: "DEMO-LOADTEST-000000" }],
  team: [{ role: "owner", email: "loadtest.owner@example.com", display_name: "Load Test Owner" }],
  medicines: 10_000,
};

async function upload(admin: SupabaseClient, path: string, bytes: Buffer, contentType: string) {
  const { error } = await admin.storage.from("public-assets").upload(path, bytes, { contentType, upsert: true });
  if (error) throw error;
}

async function seedPharmacy(admin: SupabaseClient, d: DemoPharmacy, creds: string[]) {
  const existing = await admin.from("pharmacies").select("id, is_demo").eq("slug", d.slug).maybeSingle();
  if (existing.data && !existing.data.is_demo) throw new Error(`Slug ${d.slug} belongs to a real (non-demo) pharmacy. Not touching it.`);
  if (existing.data) {
    const files = await admin.storage.from("public-assets").list(`${existing.data.id}`, { limit: 100 });
    for (const folder of files.data ?? []) {
      const inner = await admin.storage.from("public-assets").list(`${existing.data.id}/${folder.name}`, { limit: 100 });
      const paths = (inner.data ?? []).map((f) => `${existing.data!.id}/${folder.name}/${f.name}`);
      if (paths.length) await admin.storage.from("public-assets").remove(paths);
    }
    const del = await admin.from("pharmacies").delete().eq("id", existing.data.id);
    if (del.error) throw del.error;
  }

  const ph = await admin
    .from("pharmacies")
    .insert({
      slug: d.slug,
      legal_name: d.legal_name,
      pharmacy_type: d.type,
      institution_name: d.institution_name ?? null,
      address_line1: d.address_line1,
      locality: d.locality,
      city: d.city,
      district: d.district,
      state: "Uttar Pradesh",
      pin_code: d.pin_code,
      phone: d.phone,
      email: `${d.slug}@example.com`,
      maps_url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${d.locality}, ${d.city}`)}`,
      brand_primary: d.colour,
      business_hours: [1, 2, 3, 4, 5, 6].map((day) => ({ day, open: "09:00", close: "21:30", closed: false })).concat([{ day: 0, open: "10:00", close: "14:00", closed: false }]),
      hours_note: "Demo hours (fictional).",
      is_demo: true,
      is_published: true,
    })
    .select("id")
    .single();
  if (ph.error) throw ph.error;
  const pharmacyId = ph.data.id as string;

  const domains = [`${d.slug}.localhost`, `${d.slug}.localhost:${port}`];
  const dom = await admin.from("pharmacy_domains").insert(domains.map((hostname, i) => ({ pharmacy_id: pharmacyId, hostname, is_primary: i === 1 })));
  if (dom.error) throw dom.error;

  // Team accounts (fresh random passwords each run).
  let ownerLogin: { email: string; password: string } | null = null;
  for (const m of d.team) {
    const password = generatePassword();
    const userId = await ensureUser(admin, m.email, password);
    const mem = await admin.from("pharmacy_users").insert({ pharmacy_id: pharmacyId, user_id: userId, role: m.role, display_name: m.display_name });
    if (mem.error) throw mem.error;
    creds.push(`${d.slug}\t${m.role}\t${m.email}\t${password}`);
    if (m.role === "owner") ownerLogin = { email: m.email, password };
  }
  if (!ownerLogin) throw new Error("demo pharmacy needs an owner");

  // Everything below runs as the OWNER through RLS, exactly like the dashboard.
  const owner = await userClient(ownerLogin.email, ownerLogin.password);

  const logo = await sharp(Buffer.from(svgLogo(d.initials, d.colour))).png().toBuffer();
  const logoPath = `${pharmacyId}/logo/demo-logo.png`;
  await upload(admin, logoPath, logo, "image/png");
  const avatar = await sharp(Buffer.from(svgAvatar())).jpeg({ quality: 85 }).toBuffer();
  const avatarPath = `${pharmacyId}/pharmacists/demo-avatar.jpg`;
  await upload(admin, avatarPath, avatar, "image/jpeg");

  const upd = await owner.from("pharmacies").update({ logo_path: logoPath }).eq("id", pharmacyId);
  if (upd.error) throw upd.error;
  const settings = await owner
    .from("pharmacy_settings")
    .update({
      public_inventory_fields: d.publicFields,
      show_price_list: true,
      price_list_note: "DEMO — illustrative prices only. Prices are per the unit shown on each line.",
      disclosure_note: "DEMO — this is a fictional pharmacy used to demonstrate the website template.",
    })
    .eq("pharmacy_id", pharmacyId);
  if (settings.error) throw settings.error;

  for (const [i, l] of d.licences.entries()) {
    const ins = await owner.from("pharmacy_licences").insert({ pharmacy_id: pharmacyId, ...l, status: "active", display_order: i, retention_details: "DEMO — fictional licence for demonstration." });
    if (ins.error) throw ins.error;
  }
  const pharm = await owner.from("pharmacists").insert({
    pharmacy_id: pharmacyId,
    ...d.pharmacist,
    council_name: "Demo Pharmacy Council (fictional)",
    photo_path: avatarPath,
    photo_taken_on: "2026-10-01",
    appointed_on: "2024-04-01",
    is_primary: true,
  });
  if (pharm.error) throw pharm.error;

  // Inventory draft.
  const meds = demoMedicines();
  const target = d.medicines ?? meds.length;
  const medRows: Array<Record<string, unknown>> = [];
  const draftRows: Array<{ key: string; row: Record<string, unknown> }> = [];
  const seen = new Set<string>();
  for (let i = 0; i < target; i++) {
    const m = meds[i % meds.length]!;
    const variant = d.medicines ? ` V${Math.floor(i / meds.length) + 1}` : "";
    const name = `${m.name}${variant}`;
    const key = `${name}|${m.strength}|${m.mfr}|${m.pack}`;
    if (!seen.has(key)) {
      seen.add(key);
      medRows.push({ pharmacy_id: pharmacyId, name, generic_name: m.generic, brand_name: m.brand, manufacturer: m.mfr, strength: m.strength, dosage_form: m.form, pack_size: m.pack });
    }
    const mrp = Math.round(m.mrp * 100);
    const hospital = d.type === "hospital";
    draftRows.push({
      key,
      row: {
        pharmacy_id: pharmacyId,
        batch_number: d.medicines ? `${m.batch}-${i}` : m.batch,
        expiry_date: m.expiry,
        quantity: m.qty,
        stock_unit: m.form === "Infusion" || m.form === "Injection" ? "units" : "packs",
        mrp_paise: mrp,
        selling_price_paise: hospital ? Math.round(mrp * 0.9) : null,
        purchase_price_paise: hospital ? Math.round(mrp * 0.62) : null,
        price_unit: `per ${m.pack.toLowerCase()}`,
      },
    });
  }
  const idByKey = new Map<string, string>();
  for (let i = 0; i < medRows.length; i += 1000) {
    const ins = await owner.from("medicines").insert(medRows.slice(i, i + 1000)).select("id, name, strength, manufacturer, pack_size");
    if (ins.error) throw ins.error;
    for (const r of ins.data) idByKey.set(`${r.name}|${r.strength}|${r.manufacturer}|${r.pack_size}`, r.id as string);
  }
  const drafts = draftRows.map(({ key, row }) => ({ ...row, medicine_id: idByKey.get(key) }));
  for (let i = 0; i < drafts.length; i += 1000) {
    const ins = await owner.from("inventory_drafts").insert(drafts.slice(i, i + 1000));
    if (ins.error) throw ins.error;
  }

  const pub = await owner.rpc("publish_inventory", {
    p_pharmacy_id: pharmacyId,
    p_confirmation: "DEMO: I confirm this fictional stock list is ready to publish.",
    p_notes: "Initial demo publication",
  });
  if (pub.error) throw pub.error;
  await owner.auth.signOut();
  console.log(`  ${d.slug}: ${drafts.length} stock records published — http://${d.slug}.localhost:${port}/`);
}

async function main() {
  guard();
  const admin = serviceClient();
  const list = process.argv.includes("--load-test") ? [...PHARMACIES, LOAD_TEST] : PHARMACIES;
  const creds: string[] = [
    "# FICTIONAL demo logins generated by scripts/seed-demo.ts. Local use only. Do not commit.",
    "# slug\trole\temail\tpassword",
  ];
  console.log("Seeding fictional demo pharmacies…");
  for (const d of list) await seedPharmacy(admin, d, creds);
  writeFileSync(".demo-credentials.local", creds.join("\n") + "\n", { mode: 0o600 });
  console.log("Demo logins written to .demo-credentials.local");
  await expireAppCache(list.map((d) => d.slug), { domains: true });
}

main().catch((e) => {
  console.error("Seeding failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
