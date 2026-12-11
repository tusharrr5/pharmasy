import { existsSync, readFileSync } from "node:fs";
import { type Browser, type Page, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

for (const f of [".env.local"]) if (existsSync(f)) process.loadEnvFile(f);

export const PORT = Number(process.env.E2E_PORT ?? 3000);
export const RETAIL = `http://sharma-demo.localhost:${PORT}`;
export const HOSPITAL = `http://hospital-demo.localhost:${PORT}`;

type Cred = { slug: string; role: string; email: string; password: string };
export function creds(slug: string, role: string): Cred {
  const lines = readFileSync(".demo-credentials.local", "utf8").split("\n").filter((l) => l && !l.startsWith("#"));
  const all = lines.map((l) => {
    const [s, r, email, password] = l.split("\t");
    return { slug: s!, role: r!, email: email!, password: password! };
  });
  const c = all.find((x) => x.slug === slug && x.role === role);
  if (!c) throw new Error(`No demo credential for ${slug}/${role}`);
  return c;
}

export async function login(page: Page, base: string, slug: string, role: string) {
  const c = creds(slug, role);
  await page.goto(`${base}/admin/login`);
  await page.getByLabel(/email/i).fill(c.email);
  await page.getByLabel(/password/i).fill(c.password);
  await page.getByRole("button", { name: /log in|sign in/i }).click();
}

export async function loggedIn(page: Page, base: string, slug: string, role: string) {
  await login(page, base, slug, role);
  await expect(page.getByTestId("admin-pharmacy-name")).toBeVisible();
}

export function service() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
}

export async function pharmacyId(slug: string): Promise<string> {
  const { data } = await service().from("pharmacies").select("id").eq("slug", slug).single();
  return data!.id as string;
}

export const authFile = (slug: string, role: string) => `playwright/.auth/${slug}-${role}.json`;

/** A page already signed in as the given role (session saved by auth.setup.ts). */
export async function asRole(browser: Browser, slug: string, role: string): Promise<Page> {
  const ctx = await browser.newContext({ storageState: authFile(slug, role) });
  return ctx.newPage();
}
