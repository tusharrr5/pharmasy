import { expect, test } from "@playwright/test";
import { HOSPITAL, RETAIL, service } from "./helpers";

async function liveCount(slug: string): Promise<number> {
  const { data } = await service().from("pharmacies").select("id").eq("slug", slug).single();
  const r = await service().from("public_pharmacy_profiles").select("stock_record_count").eq("id", data!.id).single();
  return r.data!.stock_record_count as number;
}

test.describe("public pharmacy website", () => {
  test("home shows the disclosure summary for the host's pharmacy", async ({ page }) => {
    await page.goto(RETAIL + "/");
    await expect(page.getByTestId("pharmacy-name")).toHaveText("Sharma Medical Store — Demo");
    await expect(page.getByTestId("demo-banner")).toBeVisible();
    await expect(page.getByTestId("home-licences")).toContainText("DEMO-UP-GZB-20B-000000");
    await expect(page.getByTestId("home-pharmacists")).toContainText("Demo Pharmacist (fictional)");
    await expect(page.getByTestId("stock-freshness")).toHaveAttribute("data-status", "current");
    await expect(page.getByTestId("stock-confirmed-at")).toContainText("IST");
  });

  test("host routing serves a different pharmacy on another host", async ({ page }) => {
    await page.goto(HOSPITAL + "/");
    await expect(page.getByTestId("pharmacy-name")).toHaveText("City Care Hospital Pharmacy — Demo");
  });

  test("every public page renders without errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    for (const path of ["/", "/licence", "/pharmacist", "/stock", "/price-list", "/disclosure", "/contact", "/privacy"]) {
      const res = await page.goto(RETAIL + path);
      expect(res?.status(), path).toBe(200);
      await expect(page.locator("h1").first(), path).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  test("stock list: search, filter, pagination and expired handling", async ({ page }) => {
    await page.goto(RETAIL + "/stock");
    const rows = page.getByTestId("stock-row");
    await expect(rows).toHaveCount(25);
    const total = await liveCount("sharma-demo");
    await expect(page.getByText(`Showing 1–25 of ${total}`)).toBeVisible();
    await page.getByRole("link", { name: /next/i }).click();
    await expect(page).toHaveURL(/page=2/);

    await page.getByLabel(/search medicine/i).fill("metformin");
    await page.getByRole("button", { name: /^search$/i }).click();
    await expect(rows).toHaveCount(3); // two strengths, incl. one expired extra batch
    await expect(page.getByTestId("stock-table")).toContainText("Expired – not for sale");

    await page.goto(RETAIL + "/stock?av=out_of_stock");
    for (const text of await rows.allInnerTexts()) expect(text).toContain("Out of stock");

    await page.goto(RETAIL + "/stock?av=available");
    for (const text of await rows.allInnerTexts()) expect(text).not.toMatch(/Expired|Out of stock|not reported/);
  });

  test("missing quantity is shown as 'not reported', never as zero", async ({ page }) => {
    await page.goto(RETAIL + "/stock?av=unknown");
    const rows = page.getByTestId("stock-row");
    expect(await rows.count()).toBeGreaterThan(0);
    for (const text of await rows.allInnerTexts()) {
      expect(text).toContain("Quantity not reported");
      expect(text).not.toMatch(/\t0 packs/);
    }
  });

  test("CSV download contains every published row and is formula-safe", async ({ request }) => {
    const res = await request.get(RETAIL + "/stock/download");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/csv");
    const body = await res.text();
    const lines = body.trim().split(/\r?\n/);
    expect(lines.length).toBe((await liveCount("sharma-demo")) + 1); // header + every row
    expect(body).not.toMatch(/(^|,)[=+@]/m);
    expect(body).not.toMatch(/purchase/i); // retail: purchase price is private
  });

  test("print view lists all rows without pagination", async ({ page }) => {
    await page.goto(RETAIL + "/stock?view=print");
    await expect(page.getByTestId("stock-row")).toHaveCount(await liveCount("sharma-demo"));
  });

  test("retail pages never include undisclosed purchase prices", async ({ page }) => {
    await page.goto(RETAIL + "/stock?view=print");
    const html = await page.content();
    expect(html).not.toMatch(/purchase_price|Actual purchase/i);
  });

  test("hospital price list shows purchase and selling prices per unit", async ({ page }) => {
    await page.goto(HOSPITAL + "/price-list?q=albendazole");
    const row = page.getByTestId("price-row").first();
    await expect(row).toContainText("per strip of 1");
    await expect(row).toContainText("₹8.68");
    await expect(row).toContainText("₹12.60");
    await expect(row).toContainText("₹14.00");
  });

  test("language switch to Hindi and back (works as a plain form post)", async ({ page }) => {
    await page.goto(RETAIL + "/stock");
    await page.getByTestId("language-switch").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    await expect(page.locator("h1")).toHaveText("दवाओं का स्टॉक और एक्सपायरी");
    await expect(page).toHaveURL(/\/stock$/);
    await page.getByTestId("language-switch").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  test("security headers and nonce-based CSP are set", async ({ request }) => {
    const res = await request.get(RETAIL + "/");
    const h = res.headers();
    expect(h["content-security-policy"]).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    expect(h["content-security-policy"]).toMatch(/frame-ancestors 'none'/);
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["referrer-policy"]).toBeTruthy();
    expect(h["x-powered-by"]).toBeUndefined();
  });

  test("private documents and unknown records are not reachable", async ({ request }) => {
    expect((await request.get(RETAIL + "/documents/00000000-0000-0000-0000-000000000000", { maxRedirects: 0 })).status()).toBe(404);
    expect((await request.get(RETAIL + "/documents/not-a-uuid", { maxRedirects: 0 })).status()).toBe(404);
  });

  test("operator endpoints refuse requests without the server secret", async ({ request }) => {
    const body = { slugs: ["sharma-demo"] };
    expect((await request.post(RETAIL + "/api/revalidate", { data: body })).status()).toBe(401);
    expect((await request.post(RETAIL + "/api/revalidate", { data: body, headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
    expect((await request.get(RETAIL + "/api/cron/reminders")).status()).toBe(401);
    expect((await request.get(RETAIL + "/api/cron/reminders", { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
    const ok = { authorization: `Bearer ${process.env.CRON_SECRET}` };
    expect((await request.post(RETAIL + "/api/revalidate", { data: { slugs: ["../etc"] }, headers: ok })).status()).toBe(400);
    const res = await request.post(RETAIL + "/api/revalidate", { data: body, headers: ok });
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ ok: true, expired: 1 }); // returns no pharmacy data
  });

  test("no ordering, cart, payment or prescription features exist", async ({ page }) => {
    await page.goto(RETAIL + "/stock");
    await expect(page.getByRole("button", { name: /add to cart|buy|order now|checkout|upload prescription/i })).toHaveCount(0);
    for (const path of ["/cart", "/checkout", "/order"]) {
      expect((await page.goto(RETAIL + path))?.status()).toBe(404);
    }
  });
});
