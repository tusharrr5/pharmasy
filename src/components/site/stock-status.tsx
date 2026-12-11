import { AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDateTimeIST, stockFreshness } from "@/lib/dates";
import type { Locale } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/en";
import { fmt } from "@/lib/i18n/format";
import type { PublicPharmacyProfile } from "@/lib/supabase/types";

export function StockStatus({ profile, t, locale, compact = false }: { profile: PublicPharmacyProfile; t: Dictionary; locale: Locale; compact?: boolean }) {
  const f = stockFreshness(profile.stock_last_confirmed_at, profile.update_interval_days);
  if (f.status === "never") {
    return <p className="text-sm text-muted-foreground" data-testid="stock-never">{t.stockStatus.never}</p>;
  }
  const badge =
    f.status === "overdue" ? (
      <Badge variant="danger" data-testid="stock-freshness" data-status="overdue">
        <AlertTriangle aria-hidden className="size-3" />
        {fmt(t.stockStatus.overdue, { days: profile.update_interval_days })}
      </Badge>
    ) : f.status === "due" ? (
      <Badge variant="warning" data-testid="stock-freshness" data-status="due">
        <Clock aria-hidden className="size-3" />
        {t.stockStatus.due}
      </Badge>
    ) : (
      <Badge variant="success" data-testid="stock-freshness" data-status="current">
        <CheckCircle2 aria-hidden className="size-3" />
        {t.stockStatus.current}
      </Badge>
    );
  const dataChanged = profile.stock_data_published_at && profile.stock_data_published_at !== profile.stock_last_confirmed_at;
  return (
    <div className="space-y-2" data-testid="stock-status">
      <div className="flex flex-wrap items-center gap-2">{badge}</div>
      <dl className="grid gap-1 text-sm">
        <div>
          <dt className="text-muted-foreground">{t.stockStatus.lastConfirmed}</dt>
          <dd className="font-semibold text-foreground" data-testid="stock-confirmed-at">
            <time dateTime={profile.stock_last_confirmed_at ?? undefined}>{formatDateTimeIST(profile.stock_last_confirmed_at, locale)}</time>
          </dd>
        </div>
        {dataChanged ? (
          <div>
            <dt className="text-muted-foreground">{t.stockStatus.lastPublished}</dt>
            <dd className="font-medium">
              <time dateTime={profile.stock_data_published_at ?? undefined}>{formatDateTimeIST(profile.stock_data_published_at, locale)}</time>
            </dd>
          </div>
        ) : null}
      </dl>
      {profile.stock_last_confirmation_kind === "reconfirmation" && !compact ? (
        <p className="text-xs text-muted-foreground">{t.stockStatus.reconfirmedNote}</p>
      ) : null}
      {f.status === "overdue" && !compact ? (
        <p role="note" className="rounded-lg bg-danger-soft p-2 text-sm text-danger">
          {fmt(t.stockStatus.overdueNotice, { days: profile.update_interval_days })}
        </p>
      ) : null}
    </div>
  );
}
