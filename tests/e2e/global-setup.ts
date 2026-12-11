import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import pg from "pg";

/**
 * Fresh demo data (and fresh random demo passwords) for every e2e run, and a
 * clean rate-limit table so consecutive local runs start from the same state.
 * Only ever touches the LOCAL Supabase stack.
 */
export default async function globalSetup() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const api = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://invalid");
  if (!["127.0.0.1", "localhost"].includes(api.hostname)) throw new Error("e2e tests only run against a local Supabase stack");
  if (!process.env.E2E_SKIP_SEED) {
    // APP_URL lets the seed expire the app's cached public pages (the seed writes straight to the DB).
    const appUrl = `http://localhost:${process.env.E2E_PORT ?? "3000"}`;
    execFileSync("npx", ["tsx", "scripts/seed-demo.ts"], { stdio: "inherit", env: { ...process.env, DEMO_MODE: "true", APP_URL: appUrl } });
  }
  const db = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres" });
  await db.connect();
  await db.query("delete from private.rate_limits");
  await db.end();
}
