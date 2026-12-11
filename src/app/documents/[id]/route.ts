import { NextResponse } from "next/server";
import { publicSupabase } from "@/lib/supabase/public";
import { currentSlug } from "@/lib/tenant";

export const dynamic = "force-dynamic";

/**
 * Download a document that the owner has explicitly authorised for publication.
 * Uses the anon key: the storage policy itself only allows reading files that
 * appear in public_documents, so private documents cannot be fetched here.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("Not found", { status: 404 });
  const slug = await currentSlug();
  if (!slug) return new NextResponse("Not found", { status: 404 });
  const sb = publicSupabase();
  const { data: profile } = await sb.from("public_pharmacy_profiles").select("id").eq("slug", slug).maybeSingle();
  if (!profile) return new NextResponse("Not found", { status: 404 });
  const { data: doc } = await sb
    .from("public_documents")
    .select("storage_path, mime_type, title")
    .eq("id", id)
    .eq("pharmacy_id", profile.id)
    .maybeSingle();
  if (!doc) return new NextResponse("Not found", { status: 404 });
  const { data: signed, error } = await sb.storage.from("documents").createSignedUrl(doc.storage_path as string, 60, { download: true });
  if (error || !signed) return new NextResponse("Not found", { status: 404 });
  return NextResponse.redirect(signed.signedUrl, { status: 302, headers: { "Cache-Control": "no-store" } });
}
