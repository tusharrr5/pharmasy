import Link from "next/link";
import { MedicineForm } from "@/components/admin/medicine-form";
import { Card, CardContent } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { createMedicine } from "../actions";

export default async function NewMedicinePage() {
  const ctx = await requireAdmin();
  const { t } = await getDictionary();
  return (
    <div className="space-y-4">
      <Link href="/admin/inventory" className="text-sm text-brand underline">← {t.common.back}</Link>
      <h1 className="font-display text-[28px] font-semibold leading-tight text-foreground sm:text-[32px]">{t.admin.inventory.add}</h1>
      <p className="text-sm text-muted-foreground">{t.admin.inventory.intro}</p>
      <Card>
        <CardContent className="pt-5">
          <MedicineForm
            action={createMedicine}
            defaults={{}}
            labels={t.admin.inventory}
            common={{ save: t.common.save, loading: t.common.loading, optional: t.common.optional }}
            hospital={ctx.pharmacy.pharmacy_type === "hospital"}
          />
        </CardContent>
      </Card>
    </div>
  );
}
