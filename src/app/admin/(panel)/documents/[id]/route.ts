import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { uuid } from "@/lib/validation/common";

export const dynamic = "force-dynamic";

/** Members view their own (private) documents through a short-lived signed URL. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) return new NextResponse("Not found", { status: 404 });
  const result = await getAdminContext();
  if (!result.ok) return new NextResponse("Unauthorised", { status: 401 });
  const { supabase, pharmacy } = result.ctx;
  const { data: doc } = await supabase.from("uploaded_documents").select("storage_path").eq("id", id).eq("pharmacy_id", pharmacy.id).maybeSingle();
  if (!doc) return new NextResponse("Not found", { status: 404 });
  const signed = await supabase.storage.from("documents").createSignedUrl(doc.storage_path as string, 60);
  if (signed.error || !signed.data) return new NextResponse("Not found", { status: 404 });
  const res = NextResponse.redirect(signed.data.signedUrl, 303);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
