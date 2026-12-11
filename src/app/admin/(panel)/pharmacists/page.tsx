import Link from "next/link";
import { Plus } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth";
import { formatDateIST, formatDateTimeIST } from "@/lib/dates";
import { getDictionary } from "@/lib/i18n";
import { setPharmacistArchived } from "./actions";

type Row = {
  id: string;
  full_name: string;
  registration_number: string;
  qualification: string | null;
  is_primary: boolean;
  photo_path: string | null;
  appointed_on: string | null;
  archived_at: string | null;
};

export default async function PharmacistsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await requireAdmin(["owner", "manager"]);
  const { t, locale } = await getDictionary();
  const { data } = await ctx.supabase
    .from("pharmacists")
    .select("id, full_name, registration_number, qualification, is_primary, photo_path, appointed_on, archived_at")
    .eq("pharmacy_id", ctx.pharmacy.id)
    .order("display_order")
    .order("created_at");
  const rows = (data ?? []) as Row[];
  const A = t.admin.pharmacists;

  const item = (p: Row) => (
    <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 py-3" data-testid="pharmacist-row">
      <div>
        <p className="font-semibold">{p.full_name} {p.is_primary ? <Badge variant="success">{t.pharmacist.primary}</Badge> : null}</p>
        <p className="text-sm text-muted-foreground">
          {t.pharmacist.registration}: {p.registration_number}
          {p.qualification ? ` · ${p.qualification}` : ""}
        </p>
        <p className="text-xs text-muted-foreground">
          {p.photo_path ? "" : `${t.pharmacist.noPhoto} · `}
          {p.appointed_on ? `${A.appointedOn}: ${formatDateIST(p.appointed_on, locale)}` : ""}
          {p.archived_at ? ` · ${t.admin.common.archived}: ${formatDateTimeIST(p.archived_at, locale)}` : ""}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {!p.archived_at ? <Link href={`/admin/pharmacists/${p.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>{t.common.edit}</Link> : null}
        <ActionForm action={setPharmacistArchived} confirmMessage={p.archived_at ? undefined : `${t.common.archive}?`}>
          <input type="hidden" name="id" value={p.id} />
          <input type="hidden" name="archive" value={p.archived_at ? "0" : "1"} />
          <SubmitButton variant="ghost" size="sm">{p.archived_at ? t.common.restore : t.common.archive}</SubmitButton>
        </ActionForm>
      </div>
    </li>
  );

  const active = rows.filter((r) => !r.archived_at);
  const archived = rows.filter((r) => r.archived_at);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[28px] font-semibold leading-tight text-foreground sm:text-[32px]">{A.title}</h1>
        <Link href="/admin/pharmacists/new" className={buttonVariants()}><Plus aria-hidden />{A.add}</Link>
      </div>
      {sp.saved ? <Alert variant="success">{A.saved}</Alert> : null}
      <Card>
        <CardContent className="pt-2">
          {active.length === 0 ? <p className="py-4 text-sm text-muted-foreground">{t.pharmacist.none}</p> : <ul className="divide-y divide-border">{active.map(item)}</ul>}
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
