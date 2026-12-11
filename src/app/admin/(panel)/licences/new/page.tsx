import Link from "next/link";
import { LicenceForm } from "@/components/admin/licence-form";
import { Card, CardContent } from "@/components/ui/card";
import { isOwner, requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { saveLicence } from "../actions";

export default async function NewLicencePage() {
  const ctx = await requireAdmin(["owner", "manager"]);
  const { t } = await getDictionary();
  return (
    <div className="space-y-4">
      <Link href="/admin/licences" className="text-sm text-brand underline">← {t.common.back}</Link>
      <h1 className="font-display text-[28px] font-semibold leading-tight text-foreground sm:text-[32px]">{t.admin.licences.add}</h1>
      <Card><CardContent className="pt-5"><LicenceForm action={saveLicence} t={t} d={{}} owner={isOwner(ctx.role)} /></CardContent></Card>
    </div>
  );
}
