import { DefinitionGrid, PharmacistPhoto } from "@/components/site/bits";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatDateIST } from "@/lib/dates";
import type { Locale } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/en";
import { fmt } from "@/lib/i18n/format";
import type { PublicPharmacist } from "@/lib/supabase/types";

export function PharmacistCards({ pharmacists, t, locale }: { pharmacists: PublicPharmacist[]; t: Dictionary; locale: Locale }) {
  if (pharmacists.length === 0) return <p className="text-sm text-muted-foreground">{t.pharmacist.none}</p>;
  return (
    <div className="grid gap-4 lg:grid-cols-2" data-testid="pharmacist-list">
      {pharmacists.map((p) => (
        <Card key={p.id}>
          <CardContent className="flex flex-col gap-4 pt-4 sm:flex-row sm:pt-5">
            <PharmacistPhoto path={p.photo_path} alt={fmt(t.pharmacist.photoOf, { name: p.full_name })} size={120} />
            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold">{p.full_name}</h2>
                {p.is_primary ? <Badge>{t.pharmacist.primary}</Badge> : null}
              </div>
              <DefinitionGrid
                className="sm:grid-cols-1"
                items={[
                  { label: t.pharmacist.registration, value: <span className="font-mono">{p.registration_number}</span>, testId: "pharmacist-registration" },
                  ...(p.council_name ? [{ label: t.pharmacist.council, value: p.council_name }] : []),
                  ...(p.qualification ? [{ label: t.pharmacist.qualification, value: p.qualification }] : []),
                  ...(p.photo_taken_on ? [{ label: t.pharmacist.photoDate, value: formatDateIST(p.photo_taken_on, locale) }] : []),
                ]}
              />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
