import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { CSV_BOM, toCsvLine } from "@/lib/import/csv-writer";
import { uuid } from "@/lib/validation/common";

export const dynamic = "force-dynamic";

/** Downloadable report of rows that were rejected or flagged as duplicates. */
export async function GET(_req: Request, { params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  if (!uuid.safeParse(jobId).success) return new NextResponse("Not found", { status: 404 });
  const result = await getAdminContext();
  if (!result.ok) return new NextResponse("Unauthorised", { status: 401 });
  const ctx = result.ctx;
  if (!["owner", "manager"].includes(ctx.role)) return new NextResponse("Forbidden", { status: 403 });
  const { data: job } = await ctx.supabase.from("import_jobs").select("id, file_name, headers").eq("id", jobId).eq("pharmacy_id", ctx.pharmacy.id).maybeSingle();
  if (!job) return new NextResponse("Not found", { status: 404 });

  const headers = (job.headers as string[]) ?? [];
  const lines: string[] = [toCsvLine(["Row", "Status", "Problems", ...headers])];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await ctx.supabase
      .from("import_job_rows")
      .select("row_number, status, errors, raw")
      .eq("job_id", job.id)
      .neq("status", "valid")
      .order("row_number")
      .range(from, from + 999);
    if (error) return new NextResponse("Error", { status: 500 });
    for (const r of data ?? []) {
      const raw = (r.raw as unknown[]).map((c) => String(c ?? ""));
      lines.push(toCsvLine([String(r.row_number), String(r.status), (r.errors as string[]).join("; "), ...raw]));
    }
    if (!data || data.length < 1000) break;
  }
  const base = String(job.file_name).replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 60) || "import";
  return new NextResponse(CSV_BOM + lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${base}-errors.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
