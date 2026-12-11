import { expect, test } from "@playwright/test";
import { RETAIL } from "./helpers";

test("stock list uses cards on a phone and nothing overflows horizontally", async ({ page }) => {
  await page.goto(RETAIL + "/stock");
  await expect(page.getByTestId("stock-cards")).toBeVisible();
  await expect(page.getByTestId("stock-table")).toBeHidden();
  for (const path of ["/", "/stock", "/licence", "/pharmacist", "/contact", "/price-list", "/admin/login"]) {
    await page.goto(RETAIL + path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("layout holds at 320px wide", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ["/", "/stock", "/price-list", "/disclosure"]) {
    await page.goto(RETAIL + path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});
