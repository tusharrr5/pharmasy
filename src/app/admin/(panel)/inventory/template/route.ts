import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { buildImportTemplateXlsx } from "@/lib/import/template";

export const dynamic = "force-dynamic";

export async function GET() {
  const result = await getAdminContext();
  if (!result.ok) return new NextResponse("Unauthorised", { status: 401 });
  const body = buildImportTemplateXlsx();
  return new NextResponse(Buffer.from(body), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="inventory-import-template.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
}
