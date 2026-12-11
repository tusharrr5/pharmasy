import { expect, test as setup } from "@playwright/test";
import { HOSPITAL, RETAIL, authFile, login } from "./helpers";

const ROLES: Array<[string, string, string]> = [
  [RETAIL, "sharma-demo", "owner"],
  [RETAIL, "sharma-demo", "manager"],
  [RETAIL, "sharma-demo", "staff"],
  [HOSPITAL, "hospital-demo", "owner"],
];

for (const [base, slug, role] of ROLES) {
  setup(`sign in ${slug} ${role}`, async ({ page }) => {
    await login(page, base, slug, role);
    await expect(page.getByTestId("admin-pharmacy-name")).toBeVisible();
    await page.context().storageState({ path: authFile(slug, role) });
  });
}
