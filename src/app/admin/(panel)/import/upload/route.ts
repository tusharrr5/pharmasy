import { NextResponse, type NextRequest } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { IMPORT_LIMITS, ImportFileError } from "@/lib/import/limits";
import { initialMapping } from "@/lib/import/mapping";
import { parseSpreadsheet } from "@/lib/import/parse";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Same-origin check for this cookie-authenticated POST endpoint (CSRF defence in depth). */
function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  const result = await getAdminContext();
  if (!result.ok) return NextResponse.json({ error: "Please log in again." }, { status: 401 });
  const { supabase, pharmacy, user, role } = result.ctx;
  if (role === "staff") return NextResponse.json({ error: "Your role does not allow importing files." }, { status: 403 });
  if (!(await rateLimit("import", `user:${user.id}`))) return NextResponse.json({ error: "Too many imports. Try again later." }, { status: 429 });

  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > IMPORT_LIMITS.maxFileBytes + 64 * 1024) {
    return NextResponse.json({ error: "The file is larger than 5 MB." }, { status: 413 });
  }
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Upload could not be read." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a file to upload." }, { status: 400 });
  if (file.size > IMPORT_LIMITS.maxFileBytes) return NextResponse.json({ error: "The file is larger than 5 MB." }, { status: 413 });
  const fileName = file.name.replace(/[^\w.\- ()]/g, "_").slice(0, 200) || "upload";

  let sheet;
  try {
    sheet = parseSpreadsheet(fileName, new Uint8Array(await file.arrayBuffer()));
  } catch (error) {
    const message = error instanceof ImportFileError ? error.message : "The file could not be read.";
    return NextResponse.json({ error: message }, { status: 422 });
  }

  const { data: settings } = await supabase.from("pharmacy_settings").select("import_column_mapping").eq("pharmacy_id", pharmacy.id).single();
  const mapping = initialMapping(sheet.headers, settings?.import_column_mapping);

  const { data: job, error: jobError } = await supabase
    .from("import_jobs")
    .insert({
      pharmacy_id: pharmacy.id,
      created_by: user.id,
      file_name: fileName,
      file_type: sheet.fileType,
      file_size: file.size,
      headers: sheet.headers,
      column_mapping: mapping,
      total_rows: sheet.rows.length,
    })
    .select("id")
    .single();
  if (jobError || !job) return NextResponse.json({ error: "Could not start the import." }, { status: 500 });

  const chunk = 1000;
  for (let i = 0; i < sheet.rows.length; i += chunk) {
    const rows = sheet.rows.slice(i, i + chunk).map((r) => ({
      job_id: job.id,
      pharmacy_id: pharmacy.id,
      row_number: r.line,
      raw: r.cells.slice(0, sheet.headers.length + 5),
    }));
    const { error } = await supabase.from("import_job_rows").insert(rows);
    if (error) {
      await supabase.from("import_jobs").update({ status: "failed", error_message: "Could not store rows" }).eq("id", job.id);
      return NextResponse.json({ error: "Could not store the file's rows." }, { status: 500 });
    }
  }
  return NextResponse.json({ jobId: job.id, rows: sheet.rows.length });
}
