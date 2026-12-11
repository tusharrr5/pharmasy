import { Download } from "lucide-react";
import { DefinitionGrid } from "@/components/site/bits";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateIST } from "@/lib/dates";
import type { Locale } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/en";
import type { PublicLicence } from "@/lib/supabase/types";

export function LicenceCards({ licences, t, locale }: { licences: PublicLicence[]; t: Dictionary; locale: Locale }) {
  if (licences.length === 0) return <p className="text-sm text-muted-foreground">{t.licence.none}</p>;
  return (
    <div className="grid gap-4 lg:grid-cols-2" data-testid="licence-list">
      {licences.map((l) => {
        const status = (t.licence.statuses as Record<string, string>)[l.status] ?? l.status;
        return (
          <Card key={l.id}>
            <CardHeader className="flex-row items-start justify-between gap-2">
              <CardTitle className="font-mono text-lg">{l.licence_number}</CardTitle>
              <Badge variant={l.status === "active" ? "success" : l.status === "renewal_applied" ? "warning" : "danger"}>{status}</Badge>
            </CardHeader>
            <CardContent className="space-y-4">
              <DefinitionGrid
                items={[
                  { label: t.licence.number, value: <span className="font-mono">{l.licence_number}</span> },
                  { label: t.licence.type, value: l.licence_type || t.common.notAvailable },
                  { label: t.licence.holder, value: l.holder_name, testId: "licence-holder" },
                  { label: t.licence.authority, value: l.licensing_authority || t.common.notAvailable },
                  { label: t.licence.issueDate, value: formatDateIST(l.issue_date, locale) || t.common.notAvailable },
                  { label: t.licence.validUntil, value: formatDateIST(l.valid_until, locale) || t.common.notAvailable },
                  ...(l.retention_details ? [{ label: t.licence.retention, value: l.retention_details }] : []),
                ]}
              />
              {l.document_id ? (
                <a
                  href={`/documents/${l.document_id}`}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-input px-3 text-sm font-semibold hover:bg-muted no-print"
                  rel="nofollow"
                >
                  <Download aria-hidden className="size-4" />
                  {t.licence.downloadDocument}
                </a>
              ) : null}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
