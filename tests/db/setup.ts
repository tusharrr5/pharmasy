import { existsSync } from "node:fs";

// DB tests run against a LOCAL Supabase stack (`npx supabase start`) only.
for (const f of [".env.test.local", ".env.local"]) if (existsSync(f)) process.loadEnvFile(f);
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const host = url ? new URL(url).hostname : "";
if (!["127.0.0.1", "localhost"].includes(host)) {
  throw new Error(`DB tests refuse to run against non-local Supabase (${host || "unset"}). Start the local stack with "npx supabase start".`);
}
