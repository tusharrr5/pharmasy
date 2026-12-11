import Link from "next/link";
import { AlertTriangle, CheckCircle2, Clock, ExternalLink, QrCode, Upload } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth";
import { formatDateTimeIST, stockFreshness } from "@/lib/dates";
import { getDictionary } from "@/lib/i18n";
import { fmt, formatNumber } from "@/lib/i18n/format";
import { missingDisclosureFields } from "@/lib/readiness";
import type { DashboardStats } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

export default async function AdminOverview({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await requireAdmin();
  const { t, locale } = await getDictionary();
  const { supabase, pharmacy } = ctx;
  const manage = ctx.role !== "staff";

  const [statsRes, licRes, phRes, auditRes, settingsRes] = await Promise.all([
    supabase.rpc("admin_dashboard_stats", { p_pharmacy_id: pharmacy.id }),
    supabase.from("pharmacy_licences").select("holder_name").eq("pharmacy_id", pharmacy.id).is("archived_at", null),
    supabase.from("pharmacists").select("photo_path").eq("pharmacy_id", pharmacy.id).is("archived_at", null),
    manage
      ? supabase.from("audit_logs").select("id, action, summary, created_at, entity_type").eq("pharmacy_id", pharmacy.id).order("created_at", { ascending: false }).limit(8)
      : Promise.resolve({ data: [], error: null }),
    supabase.from("pharmacy_settings").select("public_inventory_fields").eq("pharmacy_id", pharmacy.id).maybeSingle(),
  ]);
  if (statsRes.error) throw new Error(statsRes.error.message);
  const stats = statsRes.data as DashboardStats;
  const missing = missingDisclosureFields({
    pharmacy,
    licences: licRes.data ?? [],
    pharmacists: phRes.data ?? [],
    hasPublishedStock: Boolean(stats.last_confirmed_at),
    publicFields: (settingsRes.data?.public_inventory_fields as string[] | undefined) ?? [],
  });
  const fresh = stockFreshness(stats.last_confirmed_at, stats.update_interval_days);
  const n = (v: number) => formatNumber(v, locale);

  const freshnessBadge =
    fresh.status === "never" ? (
      <Badge variant="danger" data-testid="readiness-stock" data-status="never"><AlertTriangle aria-hidden className="size-3" />{t.admin.overview.neverPublished}</Badge>
    ) : fresh.status === "overdue" ? (
      <Badge variant="danger" data-testid="readiness-stock" data-status="overdue"><AlertTriangle aria-hidden className="size-3" />{t.admin.overview.updateOverdue}</Badge>
    ) : fresh.status === "due" ? (
      <Badge variant="warning" data-testid="readiness-stock" data-status="due"><Clock aria-hidden className="size-3" />{t.admin.overview.updateDue}</Badge>
    ) : (
      <Badge variant="success" data-testid="readiness-stock" data-status="current"><CheckCircle2 aria-hidden className="size-3" />{t.admin.overview.upToDate}</Badge>
    );

  return (
    <div className="space-y-5">
      <h1 className="font-display text-[28px] font-semibold leading-tight text-foreground sm:text-[32px]">{fmt(t.admin.overview.greeting, { name: ctx.displayName })}</h1>
      {sp.error === "not-allowed" ? <Alert variant="danger">{t.admin.common.notAllowed}</Alert> : null}
      {!pharmacy.is_published ? <Alert variant="warning">{t.admin.overview.notPublishedSite}</Alert> : null}
      {stats.has_unpublished_changes ? (
        <Alert variant="warning" title={t.admin.overview.unpublishedChanges}>
          <Link href="/admin/publish" className="font-semibold underline">{t.admin.overview.publishNow} →</Link>
        </Alert>
      ) : null}

      <Card>
        <CardHeader><CardTitle>{t.admin.overview.readiness}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {missing.length === 0 ? (
              <Badge variant="success" data-testid="readiness-info" data-status="complete"><CheckCircle2 aria-hidden className="size-3" />{t.admin.overview.infoComplete}</Badge>
            ) : (
              <Badge variant="warning" data-testid="readiness-info" data-status="missing"><AlertTriangle aria-hidden className="size-3" />{t.admin.overview.infoMissing}</Badge>
            )}
            {freshnessBadge}
          </div>
          {missing.length > 0 ? (
            <div>
              <p className="text-sm font-semibold">{t.admin.overview.missingFields}</p>
              <ul className="mt-1 list-inside list-disc text-sm text-muted-foreground" data-testid="missing-fields">
                {missing.map((m) => <li key={m}>{t.admin.missing[m]}</li>)}
              </ul>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className="border-brand/40">
        <CardHeader><CardTitle>{t.admin.overview.weeklyTask}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">{t.admin.overview.weeklyTaskBody}</p>
          <div className="flex flex-wrap gap-2">
            {manage ? (
              <Link href="/admin/import" className={buttonVariants({ variant: "outline" })}><Upload aria-hidden />{t.admin.nav.import}</Link>
            ) : null}
            <Link href="/admin/inventory" className={buttonVariants({ variant: "outline" })}>{t.admin.nav.inventory}</Link>
            <Link href="/admin/publish" className={buttonVariants()}>{t.admin.overview.publishNow}</Link>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: t.admin.overview.totalRecords, value: n(stats.draft_total), id: "stat-total" },
          { label: t.admin.overview.inStock, value: n(stats.draft_in_stock), id: "stat-in-stock" },
          { label: t.admin.overview.outOfStock, value: n(stats.draft_out_of_stock), id: "stat-out-of-stock" },
          { label: t.admin.overview.unknownQty, value: n(stats.draft_unknown), id: "stat-unknown" },
        ].map((s) => (
          <Card key={s.id}>
            <CardContent className="pt-4 sm:pt-5">
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className="text-2xl font-bold tabular-nums" data-testid={s.id}>{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="grid gap-4 pt-4 text-sm sm:grid-cols-2 sm:pt-5 lg:grid-cols-4">
          <div>
            <p className="text-xs text-muted-foreground">{t.admin.overview.lastPublished}</p>
            <p className="font-semibold">{formatDateTimeIST(stats.last_publication_at, locale) || "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t.admin.overview.lastConfirmed}</p>
            <p className="font-semibold" data-testid="last-confirmed">{formatDateTimeIST(stats.last_confirmed_at, locale) || "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t.admin.overview.nextTarget}</p>
            <p className="font-semibold">{fresh.nextDueAt ? formatDateTimeIST(fresh.nextDueAt, locale) : "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t.admin.overview.daysSince}</p>
            <p className={cn("font-semibold", fresh.status === "overdue" && "text-danger")} data-testid="days-since">{fresh.daysSince ?? "—"}</p>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Link href="/" target="_blank" className={buttonVariants({ variant: "outline" })}><ExternalLink aria-hidden />{t.admin.overview.preview}</Link>
        <Link href="/admin/qr" className={buttonVariants({ variant: "outline" })}><QrCode aria-hidden />{t.admin.overview.downloadQr}</Link>
      </div>

      {manage ? (
        <Card>
          <CardHeader><CardTitle>{t.admin.overview.recentChanges}</CardTitle></CardHeader>
          <CardContent>
            {(auditRes.data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.admin.activity.empty}</p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {(auditRes.data ?? []).map((a) => (
                  <li key={a.id as string} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:justify-between">
                    <span>{(a.summary as string | null) ?? (a.action as string)}</span>
                    <span className="text-xs text-muted-foreground">{formatDateTimeIST(a.created_at as string, locale)}</span>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/admin/activity" className="mt-2 inline-block text-sm font-semibold text-brand underline">{t.admin.nav.activity} →</Link>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
