import { expect, test } from "@playwright/test";
import jsQR from "jsqr";
import sharp from "sharp";
import { HOSPITAL, RETAIL, asRole, creds, loggedIn, login, pharmacyId, service } from "./helpers";

test.describe("authentication and authorisation", () => {
  test("admin pages and exports require login", async ({ page, request }) => {
    await page.goto(RETAIL + "/admin");
    await expect(page).toHaveURL(/\/admin\/login$/);
    for (const path of ["/admin/inventory/export", "/admin/qr/png", "/admin/import/00000000-0000-0000-0000-000000000000/errors"]) {
      expect((await request.get(RETAIL + path, { maxRedirects: 0 })).status(), path).toBe(401);
    }
    const res = await request.get(RETAIL + "/admin/login");
    expect(res.headers()["x-robots-tag"]).toMatch(/noindex/);
    expect(res.headers()["cache-control"]).toMatch(/no-store/);
  });

  test("wrong password is rejected with a generic message", async ({ page }) => {
    await page.goto(RETAIL + "/admin/login");
    await page.getByLabel(/email/i).fill(creds("sharma-demo", "owner").email);
    await page.getByLabel(/password/i).fill("Wrong-password-123");
    await page.getByRole("button", { name: /log in/i }).click();
    await expect(page.getByRole("alert").filter({ hasText: /incorrect/i })).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("owner can log in and log out", async ({ page }) => {
    await loggedIn(page, RETAIL, "sharma-demo", "owner");
    await expect(page.getByTestId("admin-pharmacy-name")).toHaveText("Sharma Medical Store — Demo");
    await page.getByTestId("logout").click();
    await expect(page).toHaveURL(/loggedOut=1/);
    await page.goto(RETAIL + "/admin");
    await expect(page).toHaveURL(/\/admin\/login$/);
  });

  test("an owner of one pharmacy cannot sign in to another pharmacy's admin", async ({ page }) => {
    await login(page, HOSPITAL, "sharma-demo", "owner");
    await expect(page.getByRole("alert").filter({ hasText: /does not have access/i })).toBeVisible();
    await page.goto(HOSPITAL + "/admin");
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("staff cannot reach owner/manager areas", async ({ browser }) => {
    const page = await asRole(browser, "sharma-demo", "staff");
    await expect(page.getByRole("link", { name: "Licences" })).toHaveCount(0);
    for (const path of ["/admin/licences", "/admin/settings", "/admin/import", "/admin/activity"]) {
      await page.goto(RETAIL + path);
      await expect(page, path).toHaveURL(/\/admin\?error=not-allowed/);
    }
    // Staff may update the draft but the publish form is not offered to them.
    await page.goto(RETAIL + "/admin/publish");
    await expect(page.getByTestId("publish-button")).toHaveCount(0);
  });
});

test.describe("weekly stock workflow", () => {
  test("add a medicine, publish it, see it publicly, then reconfirm", async ({ browser }) => {
    const page = await asRole(browser, "sharma-demo", "owner");
    await page.goto(RETAIL + "/admin/inventory/new");
    await page.locator("#name").fill("E2E Test Tablet");
    await page.locator("#strength").fill("5 mg");
    await page.locator("#batch_number").fill("E2E-1");
    await page.locator("#quantity").fill("12");
    await page.locator("#mrp").fill("45.50");
    await page.getByTestId("save-medicine").click();
    await expect(page).toHaveURL(/\/admin\/inventory\?saved=1/);

    // Not public before publishing.
    const pub = await page.request.get(RETAIL + "/stock?q=E2E+Test");
    expect(await pub.text()).not.toContain("E2E Test Tablet");

    await page.goto(RETAIL + "/admin/publish");
    await expect(page.getByTestId("publish-preview")).toBeVisible();
    const form = page.getByTestId("publish-form");
    await form.getByRole("checkbox").check();
    await page.getByTestId("publish-button").click();
    await expect(page.getByTestId("action-message")).toContainText(/published/i);

    await page.goto(RETAIL + "/stock?q=E2E+Test");
    await expect(page.getByTestId("stock-table")).toContainText("E2E Test Tablet");
    await expect(page.getByTestId("stock-table")).toContainText("₹45.50");

    await page.goto(RETAIL + "/admin/publish");
    await page.getByTestId("reconfirm-form").getByRole("checkbox").check();
    await page.getByTestId("reconfirm-button").click();
    await expect(page.getByTestId("action-message")).toContainText(/reconfirmed/i);
    await page.goto(RETAIL + "/");
    await expect(page.getByTestId("stock-status")).toContainText(/no changes were needed/i);
  });

  test("publishing requires the confirmation tick", async ({ browser }) => {
    const page = await asRole(browser, "sharma-demo", "owner");
    await page.goto(RETAIL + "/admin/inventory");
    // Make a draft change via quick update so the publish form is relevant.
    await page.goto(RETAIL + "/admin/publish");
    const form = page.getByTestId("publish-form");
    await form.evaluate((f: HTMLFormElement) => f.querySelectorAll("[required]").forEach((e) => e.removeAttribute("required")));
    await page.getByTestId("publish-button").click();
    await expect(page.getByTestId("action-message")).toContainText(/tick the confirmation/i);
  });

  test("overdue lists are flagged publicly (timestamp is never refreshed automatically)", async ({ browser }) => {
    const id = await pharmacyId("hospital-demo");
    const db = service();
    const tenDaysAgo = new Date(Date.now() - 10 * 86_400_000).toISOString();
    const { error } = await db.from("inventory_snapshots").update({ published_at: tenDaysAgo }).eq("pharmacy_id", id);
    expect(error).toBeNull();
    // Saving settings expires the public cache, as any admin edit does.
    const page = await asRole(browser, "hospital-demo", "owner");
    await page.goto(HOSPITAL + "/admin/disclosure");
    await page.getByRole("button", { name: /^save$/i }).click();
    await expect(page.getByTestId("action-message")).toContainText(/saved/i);
    await page.goto(HOSPITAL + "/stock");
    await expect(page.getByTestId("stock-freshness")).toHaveAttribute("data-status", "overdue");
    await expect(page.getByText(/may not reflect current stock/i)).toBeVisible();
    await page.goto(HOSPITAL + "/admin");
    await expect(page.getByText(/overdue/i).first()).toBeVisible();
  });
});

test.describe("spreadsheet import", () => {
  test("upload, map, validate, apply and download the error report", async ({ browser }) => {
    const page = await asRole(browser, "sharma-demo", "manager");
    await page.goto(RETAIL + "/admin/import");
    const csv = [
      "Item Name,Strength,Company,Batch,Exp,Stock,M.R.P.",
      "Imported Syrup,100 ml,Demo Labs Pvt Ltd (fictional),IMP-1,08/2028,14,72.25",
      "Imported Syrup,100 ml,Demo Labs Pvt Ltd (fictional),IMP-1,08/2028,14,72.25",
      "=cmd|' /C calc'!A0,1,x,y,01/2029,1,1",
      "Bad Expiry,1 mg,x,B,31/02/2029,1,1",
    ].join("\n");
    await page.locator("#file").setInputFiles({ name: "weekly-stock.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await page.getByTestId("upload-button").click();
    await expect(page).toHaveURL(/\/admin\/import\/[0-9a-f-]{36}$/);
    await expect(page.locator("#map_name")).toHaveValue("0");
    await expect(page.locator("#map_mrp")).toHaveValue("6");
    await page.getByTestId("import-mapping-form").getByRole("button", { name: /check rows/i }).click();
    await expect(page.getByTestId("import-count-valid")).toHaveText("1");
    await expect(page.getByTestId("import-count-duplicate")).toHaveText("1");
    await expect(page.getByTestId("import-count-invalid")).toHaveText("2");

    const report = await page.request.get(page.url() + "/errors");
    expect(report.status()).toBe(200);
    const text = await report.text();
    expect(text).toContain("formula");
    expect(text).toContain("'=cmd"); // neutralised in the CSV report
    expect(text).not.toMatch(/^=|,=/m);

    await page.getByTestId("import-apply-form").getByRole("button", { name: /apply/i }).click();
    await expect(page).toHaveURL(/\/admin\/publish\?imported=1/);
    await page.goto(RETAIL + "/admin/inventory?q=Imported");
    await expect(page.getByTestId("inventory-list")).toContainText("Imported Syrup");
  });

  test("rejects files that are not real spreadsheets", async ({ browser }) => {
    const page = await asRole(browser, "sharma-demo", "owner");
    await page.goto(RETAIL + "/admin/import");
    await page.locator("#file").setInputFiles({ name: "stock.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: Buffer.from("MZ\x90\x00 this is not a zip") });
    await page.getByTestId("upload-button").click();
    await expect(page.getByTestId("upload-error")).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/import$/);
  });

  test("a full replacement needs explicit confirmation of removals", async ({ browser }) => {
    const page = await asRole(browser, "sharma-demo", "owner");
    await page.goto(RETAIL + "/admin/import");
    await page.locator("#file").setInputFiles({ name: "small.csv", mimeType: "text/csv", buffer: Buffer.from("Medicine,Quantity\nOnly This,3\n") });
    await page.getByTestId("upload-button").click();
    await expect(page).toHaveURL(/\/admin\/import\/[0-9a-f-]{36}$/);
    await page.getByLabel(/full replacement/i).check();
    await page.getByTestId("import-mapping-form").getByRole("button", { name: /check rows/i }).click();
    await expect(page.getByTestId("import-count-remove")).not.toHaveText("0");
    await page.getByTestId("import-apply-form").getByRole("button", { name: /apply/i }).click();
    await expect(page.getByTestId("import-apply-form").getByTestId("action-message")).toContainText(/tick the confirmation/i);
    // Cancel instead: the draft is unchanged.
    await page.getByTestId("import-cancel-form").getByRole("button").click();
    await expect(page).toHaveURL(/cancelled=1/);
    await page.goto(RETAIL + "/admin/inventory?q=Paracetamol");
    await expect(page.getByTestId("inventory-row").first()).toBeVisible();
  });
});

test.describe("licences, pharmacists, settings and QR", () => {
  test("owner adds a licence with a redacted document and publishes it", async ({ browser }) => {
    const page = await asRole(browser, "sharma-demo", "owner");
    await page.goto(RETAIL + "/admin/licences/new");
    await page.locator("#licence_number").fill("DEMO-E2E-LIC-1");
    await page.locator("#holder_name").fill("Demo Holder");
    await page.locator("#document").setInputFiles({ name: "licence.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF") });
    await page.getByLabel(/personal identity details are hidden/i).check();
    await page.getByLabel(/publish this document/i).check();
    await page.getByLabel(/confirm these details are correct/i).check();
    await page.getByRole("button", { name: /^save$/i }).click();
    await expect(page).toHaveURL(/\/admin\/licences\?saved=1/);

    await page.goto(RETAIL + "/licence");
    await expect(page.getByTestId("licence-list")).toContainText("DEMO-E2E-LIC-1");
    const link = page.getByRole("link", { name: /download redacted copy/i });
    await expect(link).toHaveCount(1);
    const href = await link.getAttribute("href");
    const res = await page.request.get(RETAIL + href!, { maxRedirects: 0 });
    expect([302, 303, 307]).toContain(res.status());
    expect(res.headers()["location"]).toMatch(/\/storage\/v1\/object\/sign\/documents\//);
  });

  test("licence form requires the confirmation tick and rejects disguised files", async ({ browser }) => {
    const page = await asRole(browser, "sharma-demo", "manager");
    await page.goto(RETAIL + "/admin/licences/new");
    await page.locator("#licence_number").fill("DEMO-E2E-LIC-2");
    await page.locator("#holder_name").fill("Demo Holder");
    await page.getByRole("button", { name: /^save$/i }).click();
    await expect(page.getByText(/tick the confirmation/i).first()).toBeVisible();
    await page.locator("#document").setInputFiles({ name: "licence.pdf", mimeType: "application/pdf", buffer: Buffer.from("<html><script>alert(1)</script>") });
    await page.getByLabel(/personal identity details are hidden/i).check();
    await page.getByLabel(/confirm these details are correct/i).check();
    await page.getByRole("button", { name: /^save$/i }).click();
    await expect(page.getByText(/file type is not allowed/i).first()).toBeVisible();
    // Managers are not offered public publication of documents.
    await expect(page.getByLabel(/publish this document/i)).toHaveCount(0);
  });

  test("pharmacist with photo; identity numbers are refused", async ({ browser }) => {
    const page = await asRole(browser, "sharma-demo", "owner");
    await page.goto(RETAIL + "/admin/pharmacists/new");
    await page.locator("#full_name").fill("E2E Pharmacist");
    await page.locator("#registration_number").fill("1234 5678 9012");
    await page.getByLabel(/confirm these details are correct/i).check();
    await page.getByRole("button", { name: /^save$/i }).click();
    await expect(page.getByText(/aadhaar/i).first()).toBeVisible();

    await page.locator("#registration_number").fill("DEMO-REG-E2E");
    const photo = await sharp({ create: { width: 300, height: 400, channels: 3, background: "#7FA392" } }).jpeg().toBuffer();
    await page.locator("#photo").setInputFiles({ name: "me.jpg", mimeType: "image/jpeg", buffer: photo });
    await page.getByLabel(/confirm these details are correct/i).check();
    await page.getByRole("button", { name: /^save$/i }).click();
    await expect(page).toHaveURL(/\/admin\/pharmacists\?saved=1/);
    await page.goto(RETAIL + "/pharmacist");
    await expect(page.getByTestId("pharmacist-list")).toContainText("E2E Pharmacist");
    await expect(page.getByRole("img", { name: /E2E Pharmacist/ })).toBeVisible();
  });

  test("disclosure settings control public columns", async ({ browser }) => {
    const page = await asRole(browser, "sharma-demo", "owner");
    await page.goto(RETAIL + "/admin/disclosure");
    await page.getByLabel("Batch number", { exact: true }).check();
    await page.getByRole("button", { name: /^save$/i }).click();
    await expect(page.getByTestId("action-message")).toContainText(/saved/i);
    await page.goto(RETAIL + "/stock");
    await expect(page.getByTestId("stock-table").getByRole("columnheader", { name: /batch/i })).toBeVisible();
    await page.goto(RETAIL + "/admin/disclosure");
    await page.getByLabel("Batch number", { exact: true }).uncheck();
    await page.getByRole("button", { name: /^save$/i }).click();
    await expect(page.getByTestId("action-message")).toContainText(/saved/i);
    await page.goto(RETAIL + "/stock");
    await expect(page.getByTestId("stock-table").getByRole("columnheader", { name: /batch/i })).toHaveCount(0);
  });

  test("settings validation and saving", async ({ browser }) => {
    const page = await asRole(browser, "sharma-demo", "owner");
    await page.goto(RETAIL + "/admin/settings");
    await page.locator("#pin_code").fill("12");
    await page.getByLabel(/confirm these details are correct/i).check();
    await page.getByRole("button", { name: /^save$/i }).click();
    await expect(page.getByText(/6-digit PIN/i).first()).toBeVisible();
    await page.locator("#pin_code").fill("201001");
    await page.locator("#hours_note").fill("Closed on national holidays (demo).");
    await page.getByLabel(/confirm these details are correct/i).check();
    await page.getByRole("button", { name: /^save$/i }).click();
    await expect(page.getByTestId("action-message")).toContainText(/saved/i);
    await page.goto(RETAIL + "/contact");
    await expect(page.getByText("Closed on national holidays (demo).")).toBeVisible();
  });

  test("QR PNG decodes to the site URL; poster is an A4 PDF", async ({ browser }) => {
    const page = await asRole(browser, "sharma-demo", "owner");
    await page.goto(RETAIL + "/admin/qr");
    const url = (await page.getByTestId("qr-url").textContent())!;
    expect(url).toMatch(/^http:\/\/sharma-demo\.localhost(:\d+)?\/$/);
    const png = await page.request.get(RETAIL + "/admin/qr/png");
    expect(png.headers()["content-type"]).toBe("image/png");
    const { data, info } = await sharp(await png.body()).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect(jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data).toBe(url);
    const poster = await page.request.get(RETAIL + "/admin/qr/poster");
    expect(poster.headers()["content-type"]).toBe("application/pdf");
    const body = (await poster.body()).toString("latin1");
    expect(body.startsWith("%PDF-")).toBe(true);
    expect(body).toMatch(/\/MediaBox \[0 0 595\.28 841\.89\]/);
  });

  test("activity log shows who changed what; Hindi admin works", async ({ browser }) => {
    const page = await asRole(browser, "sharma-demo", "owner");
    await page.goto(RETAIL + "/admin/activity");
    await expect(page.getByRole("table")).toContainText("inventory.publish");
    await page.getByTestId("language-switch").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    await expect(page.locator("h1")).toHaveText(/गतिविधि/);
    await page.getByTestId("language-switch").click();
  });
});
