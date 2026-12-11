import Link from "next/link";
import { PharmacistForm } from "@/components/admin/pharmacist-form";
import { Card, CardContent } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { savePharmacist } from "../actions";

export default async function NewPharmacistPage() {
  await requireAdmin(["owner", "manager"]);
  const { t } = await getDictionary();
  return (
    <div className="space-y-4">
      <Link href="/admin/pharmacists" className="text-sm text-brand underline">← {t.common.back}</Link>
      <h1 className="font-display text-[28px] font-semibold leading-tight text-foreground sm:text-[32px]">{t.admin.pharmacists.add}</h1>
      <Card><CardContent className="pt-5"><PharmacistForm action={savePharmacist} t={t} d={{}} /></CardContent></Card>
    </div>
  );
}
