import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { ActionForm, FieldErrorFor, SubmitButton } from "@/components/admin/action-form";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth";
import { fmt, formatNumber } from "@/lib/i18n/format";
import { getDictionary } from "@/lib/i18n";
import { IMPORT_FIELDS } from "@/lib/inventory/fields";
import { uuid } from "@/lib/validation/common";
import { applyImport, cancelImport, validateImport } from "../actions";

export default async function ImportJobPage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  if (!uuid.safeParse(jobId).success) notFound();
  const ctx = await requireAdmin(["owner", "manager"]);
  const { t, locale } = await getDictionary();
  const { data: job } = await ctx.supabase.from("import_jobs").select("*").eq("id", jobId).eq("pharmacy_id", ctx.pharmacy.id).maybeSingle();
  if (!job) notFound();
  const headers = (job.headers as string[]) ?? [];
  const mapping = (job.column_mapping ?? {}) as Record<string, number>;
  const editable = job.status === "uploaded" || job.status === "validated";
  const validated = job.status === "validated";

  const { data: sample } = await ctx.supabase
    .from("import_job_rows")
    .select("row_number, raw")
    .eq("job_id", job.id)
    .order("row_number")
    .limit(5);
  const { data: problems } = validated
    ? await ctx.supabase
        .from("import_job_rows")
        .select("row_number, status, errors")
        .eq("job_id", job.id)
        .neq("status", "valid")
        .order("row_number")
        .limit(50)
    : { data: [] };
  const { data: warnings } = validated
    ? await ctx.supabase
        .from("import_job_rows")
        .select("row_number, errors")
        .eq("job_id", job.id)
        .eq("status", "valid")
        .neq("errors", "{}")
        .order("row_number")
        .limit(20)
    : { data: [] };

  const n = (v: unknown) => formatNumber(Number(v ?? 0), locale);
  const L = t.admin.import;

  return (
    <div className="space-y-5">
      <div>
        <Link href="/admin/import" className="text-sm text-brand underline">← {t.common.back}</Link>
        <h1 className="font-display mt-1 text-[28px] font-semibold leading-tight text-foreground sm:text-[32px]">{L.title}</h1>
        <p className="text-sm text-muted-foreground break-all">{job.file_name as string} · {n(job.total_rows)} rows · {job.status as string}</p>
      </div>
      <Alert variant="info">{L.draftOnly}</Alert>
      {job.status === "applied" ? <Alert variant="success">{L.applied}</Alert> : null}
      {job.status === "cancelled" ? <Alert variant="info">{L.cancelled}</Alert> : null}

      {sample && sample.length > 0 ? (
        <Card>
          <CardHeader><CardTitle>{L.sampleRows}</CardTitle></CardHeader>
          <CardContent>
            <Table label={L.sampleRows}>
              <THead>
                <TR>
                  <TH scope="col">{L.row}</TH>
                  {headers.map((h, i) => <TH scope="col" key={i}>{h || `#${i + 1}`}</TH>)}
                </TR>
              </THead>
              <TBody>
                {sample.map((r) => (
                  <TR key={r.row_number as number}>
                    <TD>{r.row_number as number}</TD>
                    {headers.map((_, i) => <TD key={i} className="max-w-48 truncate">{String((r.raw as unknown[])[i] ?? "")}</TD>)}
                  </TR>
                ))}
              </TBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      {editable ? (
        <Card>
          <CardHeader><CardTitle>{L.mapping}</CardTitle></CardHeader>
          <CardContent>
            <ActionForm action={validateImport} className="space-y-5" testId="import-mapping-form">
              <input type="hidden" name="job_id" value={job.id as string} />
              <p className="text-sm text-muted-foreground">{L.mappingHelp}</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {IMPORT_FIELDS.map((field) => (
                  <div key={field} className="space-y-1">
                    <Label htmlFor={`map_${field}`}>
                      {t.admin.inventory.fields[field]}
                      {field === "name" ? " *" : ""}
                    </Label>
                    <Select id={`map_${field}`} name={`map_${field}`} defaultValue={mapping[field] === undefined ? "" : String(mapping[field])}>
                      <option value="">{L.notMapped}</option>
                      {headers.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
                    </Select>
                    <FieldErrorFor name={`map_${field}`} />
                  </div>
                ))}
              </div>
              <fieldset className="space-y-2">
                <legend className="font-semibold">{L.mode}</legend>
                <label className="flex items-start gap-2 text-sm">
                  <input type="radio" name="mode" value="partial_update" defaultChecked={job.mode !== "full_replace"} className="mt-1 size-4" />
                  <span>{L.partial}</span>
                </label>
                <label className="flex items-start gap-2 text-sm">
                  <input type="radio" name="mode" value="full_replace" defaultChecked={job.mode === "full_replace"} className="mt-1 size-4" />
                  <span>{L.full}</span>
                </label>
              </fieldset>
              {ctx.pharmacy.pharmacy_type === "hospital" ? (
                <div className="max-w-sm space-y-1">
                  <Label htmlFor="default_price_unit">{L.defaultPriceUnit}</Label>
                  <Input id="default_price_unit" name="default_price_unit" maxLength={60} placeholder="per strip of 10" />
                </div>
              ) : null}
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="remember" value="on" defaultChecked className="size-4" />
                {L.rememberMapping}
              </label>
              <SubmitButton pendingLabel={L.processing}>{L.validate}</SubmitButton>
            </ActionForm>
          </CardContent>
        </Card>
      ) : null}

      {validated ? (
        <Card>
          <CardHeader><CardTitle>{L.preview}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="import-summary">
              {[
                [L.valid, job.valid_rows, "valid"],
                [L.invalid, job.invalid_rows, "invalid"],
                [L.duplicates, job.duplicate_rows, "duplicate"],
                [L.inserts, job.insert_count, "insert"],
                [L.updates, job.update_count, "update"],
                [L.unchanged, job.unchanged_count, "unchanged"],
                ...(job.mode === "full_replace" ? [[L.removals, job.remove_count, "remove"] as const] : []),
              ].map(([label, value, key]) => (
                <div key={key as string} className="rounded-md border border-border p-3">
                  <dt className="text-xs text-muted-foreground">{label as string}</dt>
                  <dd className="text-xl font-bold" data-testid={`import-count-${key}`}>{n(value)}</dd>
                </div>
              ))}
            </dl>

            {problems && problems.length > 0 ? (
              <div className="space-y-2">
                <h2 className="font-semibold">{L.problems}</h2>
                <ul className="max-h-72 space-y-1 overflow-y-auto text-sm">
                  {problems.map((p) => (
                    <li key={p.row_number as number}>
                      <span className="font-semibold">{L.row} {p.row_number as number}:</span> {(p.errors as string[]).join("; ")}
                    </li>
                  ))}
                </ul>
                <a href={`/admin/import/${job.id}/errors`} className={buttonVariants({ variant: "outline" })}>
                  <Download aria-hidden />{L.errorReport}
                </a>
              </div>
            ) : null}
            {warnings && warnings.length > 0 ? (
              <Alert variant="warning">
                <ul className="space-y-1 text-sm">
                  {warnings.map((w) => <li key={w.row_number as number}>{L.row} {w.row_number as number}: {(w.errors as string[]).join("; ")}</li>)}
                </ul>
              </Alert>
            ) : null}

            {(job.valid_rows as number) > 0 || (job.mode === "full_replace" && (job.remove_count as number) > 0) ? (
              <ActionForm action={applyImport} className="space-y-3" testId="import-apply-form">
                <input type="hidden" name="job_id" value={job.id as string} />
                {job.mode === "full_replace" && (job.remove_count as number) > 0 ? (
                  <label className="flex items-start gap-2 text-sm font-semibold">
                    <input type="checkbox" name="confirm_full" value="on" className="mt-1 size-4" />
                    <span>{fmt(L.fullConfirm, { count: n(job.remove_count) })}</span>
                  </label>
                ) : null}
                <FieldErrorFor name="confirm_full" />
                <SubmitButton pendingLabel={t.common.loading}>{L.apply}</SubmitButton>
              </ActionForm>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {editable ? (
        <ActionForm action={cancelImport} testId="import-cancel-form">
          <input type="hidden" name="job_id" value={job.id as string} />
          <SubmitButton variant="ghost">{L.cancel}</SubmitButton>
        </ActionForm>
      ) : null}
    </div>
  );
}
