import Link from "next/link";
import { notFound } from "next/navigation";
import { LicenceForm } from "@/components/admin/licence-form";
import { Card, CardContent } from "@/components/ui/card";
import { isOwner, requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { uuid } from "@/lib/validation/common";
import { saveLicence } from "../actions";

export default async function EditLicencePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const ctx = await requireAdmin(["owner", "manager"]);
  const { t } = await getDictionary();
  const { data: l } = await ctx.supabase.from("pharmacy_licences").select("*").eq("id", id).eq("pharmacy_id", ctx.pharmacy.id).maybeSingle();
  if (!l) notFound();
  return (
    <div className="space-y-4">
      <Link href="/admin/licences" className="text-sm text-brand underline">← {t.common.back}</Link>
      <h1 className="font-display text-[28px] font-semibold leading-tight text-foreground sm:text-[32px]">{t.admin.licences.edit}</h1>
      <Card>
        <CardContent className="pt-5">
          <LicenceForm
            action={saveLicence}
            t={t}
            owner={isOwner(ctx.role)}
            d={{
              id: l.id as string,
              licence_number: l.licence_number as string,
              licence_type: l.licence_type as string | null,
              holder_name: l.holder_name as string,
              issue_date: l.issue_date as string | null,
              valid_until: l.valid_until as string | null,
              retention_details: l.retention_details as string | null,
              status: l.status as string,
              licensing_authority: l.licensing_authority as string | null,
              display_order: l.display_order as number,
              hasDocument: Boolean(l.document_id),
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
