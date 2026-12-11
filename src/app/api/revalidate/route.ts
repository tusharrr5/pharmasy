import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { bearerAuthorised } from "@/lib/bearer";
import { serverEnv } from "@/lib/env";
import { DOMAINS_TAG, pharmacyTag } from "@/lib/tenant";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const body = z.object({
  slugs: z.array(z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/)).min(1).max(100),
  domains: z.boolean().optional(),
});

/**
 * Operator-only: expire cached public pages after data was changed outside the app
 * (onboarding script, demo seed, a manual SQL fix). Changes made in /admin already
 * expire the cache themselves. Requires `Authorization: Bearer $CRON_SECRET`.
 * It only marks cache entries stale; it reads and returns no data.
 */
export async function POST(req: Request) {
  if (!bearerAuthorised(req, serverEnv().CRON_SECRET)) return new NextResponse("Unauthorised", { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Expected { slugs: string[], domains?: boolean }" }, { status: 400 });
  for (const slug of parsed.data.slugs) revalidateTag(pharmacyTag(slug), { expire: 0 });
  if (parsed.data.domains) revalidateTag(DOMAINS_TAG, { expire: 0 });
  return NextResponse.json({ ok: true, expired: parsed.data.slugs.length });
}
