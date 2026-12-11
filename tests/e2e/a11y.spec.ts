import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";
import { HOSPITAL, RETAIL, asRole } from "./helpers";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function audit(page: Page, label: string) {
  const r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const summary = r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} node(s) — ${v.nodes[0]?.target.join(" ")}`);
  expect(summary, label).toEqual([]);
}

test.describe("accessibility (axe, WCAG 2.2 A/AA rules)", () => {
  for (const path of ["/", "/licence", "/pharmacist", "/stock", "/price-list", "/disclosure", "/contact", "/privacy", "/admin/login"]) {
    test(`public ${path}`, async ({ page }) => {
      await page.goto(RETAIL + path);
      await audit(page, path);
    });
  }

  test("hospital price list and Hindi pages", async ({ page }) => {
    await page.goto(HOSPITAL + "/price-list");
    await audit(page, "hospital price list");
    await page.getByTestId("language-switch").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    await audit(page, "hospital price list (hi)");
    await page.goto(HOSPITAL + "/stock");
    await audit(page, "stock (hi)");
  });

  test("admin pages", async ({ browser }) => {
    const page = await asRole(browser, "sharma-demo", "owner");
    for (const path of ["/admin", "/admin/publish", "/admin/inventory", "/admin/inventory/new", "/admin/import", "/admin/licences", "/admin/licences/new", "/admin/pharmacists", "/admin/pharmacists/new", "/admin/settings", "/admin/disclosure", "/admin/qr", "/admin/activity", "/admin/account"]) {
      await page.goto(RETAIL + path);
      await audit(page, path);
    }
  });
});
