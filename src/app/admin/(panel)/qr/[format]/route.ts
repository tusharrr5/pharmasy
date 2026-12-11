import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { en } from "@/lib/i18n/en";
import { posterPdf, qrPdf, qrPng } from "@/lib/qr";
import { publicSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const FORMATS = ["png", "pdf", "poster"] as const;
type Format = (typeof FORMATS)[number];

export async function GET(_req: Request, { params }: { params: Promise<{ format: string }> }) {
  const { format } = await params;
  if (!FORMATS.includes(format as Format)) return new NextResponse("Not found", { status: 404 });
  const result = await getAdminContext();
  if (!result.ok) return new NextResponse("Unauthorised", { status: 401 });
  const ctx = result.ctx;
  const url = await publicSiteUrl(ctx);
  const p = ctx.pharmacy;
  const name = p.display_name || p.legal_name;
  const file = ctx.slug.replace(/[^a-z0-9-]/g, "") || "pharmacy";

  let body: Buffer;
  let type: string;
  let filename: string;
  if (format === "png") {
    body = await qrPng(url);
    type = "image/png";
    filename = `${file}-qr.png`;
  } else if (format === "pdf") {
    body = await qrPdf(url, name);
    type = "application/pdf";
    filename = `${file}-qr.pdf`;
  } else {
    const { data: licence } = await ctx.supabase
      .from("pharmacy_licences")
      .select("licence_number")
      .eq("pharmacy_id", p.id)
      .is("archived_at", null)
      .in("status", ["active", "renewal_applied"])
      .order("display_order")
      .order("created_at")
      .limit(1)
      .maybeSingle();
    let logo: Buffer | null = null;
    if (p.logo_path) {
      const dl = await ctx.supabase.storage.from("public-assets").download(p.logo_path);
      if (dl.data) logo = Buffer.from(await dl.data.arrayBuffer());
    }
    // Poster text is fixed bilingual wording; it does not follow the admin's UI language.
    body = await posterPdf({
      name,
      secondaryName: p.display_name && p.display_name !== p.legal_name ? p.legal_name : p.institution_name,
      licenceNumber: (licence?.licence_number as string | undefined) ?? null,
      url,
      logo,
      scanEn: en.qrPoster.scanEn,
      scanHi: en.qrPoster.scanHi,
      licenceLabel: "Drug Licence No. / ड्रग लाइसेंस संख्या",
      demo: p.is_demo,
    });
    type = "application/pdf";
    filename = `${file}-counter-poster-a4.pdf`;
  }
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
