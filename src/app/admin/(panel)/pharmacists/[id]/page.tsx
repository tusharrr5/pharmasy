import Link from "next/link";
import { notFound } from "next/navigation";
import { PharmacistForm } from "@/components/admin/pharmacist-form";
import { Card, CardContent } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { publicStorageUrl } from "@/lib/supabase/public";
import { uuid } from "@/lib/validation/common";
import { savePharmacist } from "../actions";

export default async function EditPharmacistPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const ctx = await requireAdmin(["owner", "manager"]);
  const { t } = await getDictionary();
  const { data: p } = await ctx.supabase.from("pharmacists").select("*").eq("id", id).eq("pharmacy_id", ctx.pharmacy.id).maybeSingle();
  if (!p) notFound();
  return (
    <div className="space-y-4">
      <Link href="/admin/pharmacists" className="text-sm text-brand underline">← {t.common.back}</Link>
      <h1 className="font-display text-[28px] font-semibold leading-tight text-foreground sm:text-[32px]">{t.admin.pharmacists.edit}</h1>
      <Card>
        <CardContent className="pt-5">
          <PharmacistForm
            action={savePharmacist}
            t={t}
            d={{
              id: p.id as string,
              full_name: p.full_name as string,
              registration_number: p.registration_number as string,
              council_name: p.council_name as string | null,
              qualification: p.qualification as string | null,
              photo_taken_on: p.photo_taken_on as string | null,
              appointed_on: p.appointed_on as string | null,
              is_primary: p.is_primary as boolean,
              display_order: p.display_order as number,
              photoUrl: publicStorageUrl("public-assets", p.photo_path as string | null),
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
