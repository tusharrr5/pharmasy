import { randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import pg from "pg";

const URL_ = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = () => process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE = () => process.env.SUPABASE_SERVICE_ROLE_KEY!;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

export const service = () => createClient(URL_(), SERVICE(), opts);
export const anon = () => createClient(URL_(), ANON(), opts);

/** Superuser connection to the LOCAL stack, used only for fault injection and timing. */
export function superuser() {
  return new pg.Client({ connectionString: process.env.SUPABASE_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres" });
}

const rand = () => randomBytes(4).toString("hex");
const password = () => `${randomBytes(12).toString("base64url")}Aa1`;

export type Member = { client: SupabaseClient; userId: string; email: string };
export type Fixture = {
  id: string;
  slug: string;
  owner: Member;
  manager: Member;
  staff: Member;
};

async function makeUser(): Promise<{ id: string; email: string; password: string }> {
  const email = `t-${rand()}@example.com`;
  const pw = password();
  const r = await service().auth.admin.createUser({ email, password: pw, email_confirm: true });
  if (r.error) throw r.error;
  return { id: r.data.user!.id, email, password: pw };
}

async function signIn(email: string, pw: string): Promise<SupabaseClient> {
  const c = createClient(URL_(), ANON(), opts);
  const { error } = await c.auth.signInWithPassword({ email, password: pw });
  if (error) throw error;
  return c;
}

export async function createFixture(type: "retail" | "hospital" = "retail", published = true): Promise<Fixture> {
  const admin = service();
  const slug = `t-${rand()}`;
  const ph = await admin
    .from("pharmacies")
    .insert({ slug, legal_name: `Test Pharmacy ${slug}`, pharmacy_type: type, address_line1: "1 Test Road", city: "Lucknow", district: "Lucknow", pin_code: "226001", is_published: published })
    .select("id")
    .single();
  if (ph.error) throw ph.error;
  const id = ph.data.id as string;
  const members: Record<string, Member> = {};
  for (const role of ["owner", "manager", "staff"] as const) {
    const u = await makeUser();
    const m = await admin.from("pharmacy_users").insert({ pharmacy_id: id, user_id: u.id, role, display_name: `${role} ${slug}` });
    if (m.error) throw m.error;
    members[role] = { client: await signIn(u.email, u.password), userId: u.id, email: u.email };
  }
  return { id, slug, owner: members.owner!, manager: members.manager!, staff: members.staff! };
}

export async function destroyFixture(f: Fixture | undefined) {
  if (!f) return;
  const admin = service();
  const del = await admin.from("pharmacies").delete().eq("id", f.id);
  if (del.error) throw new Error(`fixture cleanup failed: ${del.error.message}`);
  for (const m of [f.owner, f.manager, f.staff]) {
    const u = await admin.auth.admin.deleteUser(m.userId);
    if (u.error) throw new Error(`fixture user cleanup failed: ${u.error.message}`);
  }
}

/** Add one medicine + draft batch through the member's own (RLS) session. */
export async function addStock(
  c: SupabaseClient,
  pharmacyId: string,
  m: { name: string; strength?: string; batch?: string; qty?: number | null; mrp?: number | null; selling?: number | null; purchase?: number | null; unit?: string | null; expiry?: string | null },
) {
  const med = await c
    .from("medicines")
    .insert({ pharmacy_id: pharmacyId, name: m.name, strength: m.strength ?? null, manufacturer: "Test Labs" })
    .select("id")
    .single();
  if (med.error) throw med.error;
  const d = await c
    .from("inventory_drafts")
    .insert({
      pharmacy_id: pharmacyId,
      medicine_id: med.data.id,
      batch_number: m.batch ?? "B1",
      quantity: m.qty === undefined ? 10 : m.qty,
      mrp_paise: m.mrp ?? null,
      selling_price_paise: m.selling ?? null,
      purchase_price_paise: m.purchase ?? null,
      price_unit: m.unit ?? (m.selling || m.purchase ? "per strip of 10" : null),
      expiry_date: m.expiry ?? null,
    })
    .select("id")
    .single();
  if (d.error) throw d.error;
  return { medicineId: med.data.id as string, draftId: d.data.id as string };
}

export const CONFIRM = "I confirm the stock list is accurate.";
