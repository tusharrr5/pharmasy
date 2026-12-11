import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against the local Supabase stack and the demo seed.
 * Hostnames under *.localhost resolve to 127.0.0.1 in Chromium, which lets us
 * exercise multi-pharmacy host routing (sharma-demo vs hospital-demo).
 */
const PORT = Number(process.env.E2E_PORT ?? 3000);
export const RETAIL = `http://sharma-demo.localhost:${PORT}`;
export const HOSPITAL = `http://hospital-demo.localhost:${PORT}`;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  globalSetup: "./tests/e2e/global-setup.ts",
  use: { baseURL: RETAIL, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /mobile\.spec\.ts/, dependencies: ["setup"] },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: {
    command: process.env.E2E_PROD ? `npm run start -- -p ${PORT}` : `npm run dev -- -p ${PORT}`,
    url: `${RETAIL}/api/health`,
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
