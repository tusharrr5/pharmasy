import Link from "next/link";
import { FileText, Plus } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { CheckField } from "@/components/admin/form-field";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { isOwner, requireAdmin } from "@/lib/auth";
import { formatDateIST } from "@/lib/dates";
import { getDictionary } from "@/lib/i18n";
import { setDocumentPublic, setLicenceArchived } from "./actions";

type LicenceRow = {
  id: string;
  licence_number: string;
  licence_type: string | null;
  holder_name: string;
  valid_until: string | null;
  status: string;
  archived_at: string | null;
  document_id: string | null;
  uploaded_documents: { id: string; is_public: boolean; is_redacted: boolean; archived_at: string | null } | null;
};

export default async function LicencesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await requireAdmin(["owner", "manager"]);
  const { t, locale } = await getDictionary();
  const owner = isOwner(ctx.role);
  const { data } = await ctx.supabase
    .from("pharmacy_licences")
    .select("id, licence_number, licence_type, holder_name, valid_until, status, archived_at, document_id, uploaded_documents!licence_document_fk(id, is_public, is_redacted, archived_at)")
    .eq("pharmacy_id", ctx.pharmacy.id)
    .order("archived_at", { ascending: true, nullsFirst: true })
    .order("display_order")
    .order("created_at");
  const rows = (data ?? []) as unknown as LicenceRow[];
  const active = rows.filter((r) => !r.archived_at);
  const archived = rows.filter((r) => r.archived_at);
  const A = t.admin.licences;

  const item = (l: LicenceRow) => {
    const doc = l.uploaded_documents;
    return (
      <li key={l.id} className="space-y-2 py-3" data-testid="licence-row">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-semibold">{l.licence_number}{l.licence_type ? ` · ${l.licence_type}` : ""}</p>
            <p className="text-sm text-muted-foreground">{l.holder_name}{l.valid_until ? ` · ${t.licence.validUntil}: ${formatDateIST(l.valid_until, locale)}` : ""}</p>
          </div>
          <Badge variant={l.status === "active" ? "success" : "warning"}>{t.licence.statuses[l.status as keyof typeof t.licence.statuses]}</Badge>
        </div>
        {doc ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <FileText aria-hidden className="size-4" />
            <span>{doc.is_public ? A.documentPublic : A.documentPrivate}</span>
            <a className="text-brand underline" href={`/admin/documents/${doc.id}`} target="_blank" rel="noopener">{A.viewDocument}</a>
          </div>
        ) : null}
        <div className="flex flex-wrap items-start gap-2">
          <Link href={`/admin/licences/${l.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>{t.common.edit}</Link>
          <ActionForm action={setLicenceArchived} confirmMessage={l.archived_at ? undefined : A.supersede}>
            <input type="hidden" name="id" value={l.id} />
            <input type="hidden" name="archive" value={l.archived_at ? "0" : "1"} />
            <SubmitButton variant="ghost" size="sm">{l.archived_at ? t.common.restore : A.supersede}</SubmitButton>
          </ActionForm>
          {owner && doc && !l.archived_at ? (
            <ActionForm action={setDocumentPublic} className="flex flex-wrap items-start gap-2">
              <input type="hidden" name="document_id" value={doc.id} />
              <input type="hidden" name="public" value={doc.is_public ? "0" : "1"} />
              {!doc.is_public ? <CheckField name="redacted" label={A.redactedTick} defaultChecked={doc.is_redacted} /> : null}
              <SubmitButton variant="ghost" size="sm">{doc.is_public ? A.withdrawDocument : A.publishDocument}</SubmitButton>
            </ActionForm>
          ) : null}
        </div>
      </li>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[28px] font-semibold leading-tight text-foreground sm:text-[32px]">{A.title}</h1>
        <Link href="/admin/licences/new" className={buttonVariants()}><Plus aria-hidden />{A.add}</Link>
      </div>
      {sp.saved ? <Alert variant="success">{A.saved}</Alert> : null}
      <Alert variant="info">{t.licence.verifyNote}</Alert>
      <Card>
        <CardContent className="pt-2">
          {active.length === 0 ? <p className="py-4 text-sm text-muted-foreground">{t.licence.none}</p> : <ul className="divide-y divide-border">{active.map(item)}</ul>}
        </CardContent>
      </Card>
      {archived.length > 0 ? (
        <Card>
          <CardHeader><CardTitle>{A.archivedList}</CardTitle></CardHeader>
          <CardContent><ul className="divide-y divide-border">{archived.map(item)}</ul></CardContent>
        </Card>
      ) : null}
    </div>
  );
}
