import Link from "next/link";
import { FileSpreadsheet } from "lucide-react";
import { ImportUploader } from "@/components/admin/import-uploader";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth";
import { formatDateTimeIST } from "@/lib/dates";
import { getDictionary } from "@/lib/i18n";

export default async function ImportPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await requireAdmin(["owner", "manager"]);
  const { t, locale } = await getDictionary();
  const { data: jobs } = await ctx.supabase
    .from("import_jobs")
    .select("id, file_name, status, total_rows, valid_rows, invalid_rows, created_at, mode")
    .eq("pharmacy_id", ctx.pharmacy.id)
    .order("created_at", { ascending: false })
    .limit(10);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[28px] font-semibold leading-tight text-foreground sm:text-[32px]">{t.admin.import.title}</h1>
        <p className="text-sm text-muted-foreground">{t.admin.import.intro}</p>
      </div>
      {sp.cancelled ? <Alert variant="success">{t.admin.import.cancelled}</Alert> : null}
      <Alert variant="info">{t.admin.import.draftOnly}</Alert>
      <Card>
        <CardContent className="space-y-4 pt-5">
          <ImportUploader labels={{ file: t.admin.import.file, upload: t.admin.import.upload, uploading: t.admin.import.uploading, processing: t.admin.import.processing, cancel: t.common.cancel }} />
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- file download from a route handler, not a page */}
          <a href="/admin/inventory/template" className={buttonVariants({ variant: "ghost" })}><FileSpreadsheet aria-hidden />{t.admin.inventory.template}</a>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>{t.admin.import.jobs}</CardTitle></CardHeader>
        <CardContent>
          {(jobs ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">—</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {(jobs ?? []).map((j) => (
                <li key={j.id as string} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    {["uploaded", "validated"].includes(j.status as string) ? (
                      <Link className="font-semibold text-brand underline" href={`/admin/import/${j.id}`}>{j.file_name as string}</Link>
                    ) : (
                      <span className="font-semibold">{j.file_name as string}</span>
                    )}
                    <span className="block text-xs text-muted-foreground">{formatDateTimeIST(j.created_at as string, locale)} · {j.total_rows as number} rows</span>
                  </span>
                  <Badge variant={j.status === "applied" ? "success" : j.status === "cancelled" || j.status === "failed" ? "neutral" : "warning"}>{j.status as string}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
