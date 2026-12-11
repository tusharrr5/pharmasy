import Link from "next/link";
import { ActionForm, FieldErrorFor, SubmitButton } from "@/components/admin/action-form";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Textarea } from "@/components/ui/input";
import { requireAdmin } from "@/lib/auth";
import { formatDateTimeIST } from "@/lib/dates";
import { getDictionary } from "@/lib/i18n";
import { fmt, formatNumber } from "@/lib/i18n/format";
import { formatPaise } from "@/lib/money";
import type { PublishPreview } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";
import { discardDraft, publishStock, reconfirmStock, restoreSnapshot } from "./actions";

type DiffRow = {
  change: "added" | "removed" | "changed";
  draft_id: string;
  medicine_name: string;
  strength: string | null;
  batch_number: string | null;
  old_quantity: string | null;
  new_quantity: string | null;
  old_availability: string | null;
  new_availability: string | null;
  old_mrp_paise: number | null;
  new_mrp_paise: number | null;
};

const CHANGE_KINDS = ["added", "removed", "changed"] as const;

export default async function PublishPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await requireAdmin();
  const { t, locale } = await getDictionary();
  const canPublish = ctx.role === "owner" || ctx.role === "manager";
  const kind = CHANGE_KINDS.find((k) => k === sp.changes) ?? "added";

  const [previewRes, diffRes, historyRes] = await Promise.all([
    ctx.supabase.rpc("inventory_publish_preview", { p_pharmacy_id: ctx.pharmacy.id }),
    ctx.supabase.rpc("inventory_draft_diff", { p_pharmacy_id: ctx.pharmacy.id, p_change: kind, p_limit: 50, p_offset: 0 }),
    ctx.supabase
      .from("inventory_snapshots")
      .select("id, kind, published_at, published_by_name, record_count, added_count, removed_count, changed_count, data_snapshot_id")
      .eq("pharmacy_id", ctx.pharmacy.id)
      .order("published_at", { ascending: false })
      .limit(20),
  ]);
  if (previewRes.error) throw new Error(previewRes.error.message);
  const p = previewRes.data as PublishPreview;
  const diff = (diffRes.data ?? []) as DiffRow[];
  const history = historyRes.data ?? [];
  const n = (v: number) => formatNumber(v, locale);
  const hasChanges = p.added + p.removed + p.changed > 0 || p.has_unpublished_changes;
  const warnings = [
    p.expired > 0 && fmt(t.admin.publish.expired, { count: n(p.expired) }),
    p.unknown > 0 && fmt(t.admin.publish.unknownQty, { count: n(p.unknown) }),
    p.missing_mrp > 0 && fmt(t.admin.publish.missingMrp, { count: n(p.missing_mrp) }),
    p.missing_price_unit > 0 && fmt(t.admin.publish.missingPriceUnit, { count: n(p.missing_price_unit) }),
    p.purchase_above_mrp > 0 && fmt(t.admin.publish.purchaseAboveMrp, { count: n(p.purchase_above_mrp) }),
    p.selling_above_mrp > 0 && fmt(t.admin.publish.sellingAboveMrp, { count: n(p.selling_above_mrp) }),
  ].filter(Boolean) as string[];

  return (
    <div className="space-y-5">
      <h1 className="font-display text-[28px] font-semibold leading-tight text-foreground sm:text-[32px]">{t.admin.publish.title}</h1>
      <ol className="grid gap-2 text-sm sm:grid-cols-3">
        <li className="rounded-lg border border-border bg-card p-3"><Link href="/admin/inventory" className="font-semibold text-brand underline">{t.admin.publish.step1}</Link></li>
        <li className="rounded-lg border border-brand bg-brand-soft p-3 font-semibold">{t.admin.publish.step2}</li>
        <li className="rounded-lg border border-border bg-card p-3 font-semibold">{t.admin.publish.step3}</li>
      </ol>

      <Card>
        <CardHeader><CardTitle>{t.admin.publish.draftVsLive}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5" data-testid="publish-preview">
            {[
              { label: t.admin.publish.draftRecords, v: p.draft_count, id: "draft-count" },
              { label: t.admin.publish.liveRecords, v: p.published_count, id: "live-count" },
              { label: t.admin.publish.added, v: p.added, id: "added-count" },
              { label: t.admin.publish.removed, v: p.removed, id: "removed-count" },
              { label: t.admin.publish.changed, v: p.changed, id: "changed-count" },
            ].map((s) => (
              <div key={s.id} className="rounded-lg bg-muted p-3">
                <p className="text-xs text-muted-foreground">{s.label}</p>
                <p className="text-xl font-bold tabular-nums" data-testid={s.id}>{n(s.v)}</p>
              </div>
            ))}
          </div>
          {!hasChanges && p.current_snapshot_id ? <Alert variant="info">{t.admin.publish.noChanges}</Alert> : null}

          <div>
            <div role="tablist" aria-label={t.admin.publish.viewChanges} className="flex gap-1">
              {CHANGE_KINDS.map((k) => (
                <Link
                  key={k}
                  role="tab"
                  aria-selected={k === kind}
                  href={`/admin/publish?changes=${k}`}
                  scroll={false}
                  className={cn("min-h-10 rounded-lg px-3 py-2 text-sm font-semibold", k === kind ? "bg-brand text-brand-foreground" : "bg-muted")}
                >
                  {t.admin.publish[k]} ({n(p[k])})
                </Link>
              ))}
            </div>
            {diff.length > 0 ? (
              <div role="region" aria-label={t.admin.publish[kind]} tabIndex={0} className="mt-3 overflow-x-auto rounded-lg border border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                <table className="w-full text-sm">
                  <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-3 py-2">{t.admin.inventory.fields.name}</th>
                      <th scope="col" className="px-3 py-2">{t.admin.inventory.fields.batch_number}</th>
                      <th scope="col" className="px-3 py-2 text-right">{t.admin.inventory.fields.quantity}</th>
                      <th scope="col" className="px-3 py-2 text-right">{t.stock.mrp}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {diff.map((d) => (
                      <tr key={`${d.change}-${d.draft_id}`}>
                        <td className="px-3 py-2 font-medium">{d.medicine_name}{d.strength ? <span className="text-muted-foreground"> · {d.strength}</span> : null}</td>
                        <td className="px-3 py-2 font-mono text-xs">{d.batch_number ?? "—"}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {d.change === "changed" && d.old_quantity !== d.new_quantity ? <><s className="text-muted-foreground">{d.old_quantity ?? "—"}</s> → </> : null}
                          {(d.change === "removed" ? d.old_quantity : d.new_quantity) ?? "—"}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {d.change === "changed" && d.old_mrp_paise !== d.new_mrp_paise ? <><s className="text-muted-foreground">{formatPaise(d.old_mrp_paise) || "—"}</s> → </> : null}
                          {formatPaise(d.change === "removed" ? d.old_mrp_paise : d.new_mrp_paise) || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>

          {warnings.length > 0 ? (
            <Alert variant="warning" title={t.admin.publish.warnings}>
              <ul className="list-inside list-disc" data-testid="publish-warnings">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            </Alert>
          ) : null}
        </CardContent>
      </Card>

      {canPublish ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="border-brand/50">
            <CardHeader>
              <CardTitle>{t.admin.publish.step3}</CardTitle>
            </CardHeader>
            <CardContent>
              {p.draft_count === 0 ? (
                <Alert variant="warning">{t.admin.publish.emptyDraft}</Alert>
              ) : (
                <ActionForm action={publishStock} className="space-y-3" testId="publish-form">
                  <div className="space-y-1">
                    <Label htmlFor="confirmation">{t.admin.publish.confirmText}</Label>
                    <Textarea id="confirmation" name="confirmation" defaultValue={t.admin.publish.confirmDefault} required maxLength={1000} />
                    <FieldErrorFor name="confirmation" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="notes">{t.admin.publish.notes}</Label>
                    <Textarea id="notes" name="notes" maxLength={1000} className="min-h-16" />
                  </div>
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" name="confirmed" className="mt-1 size-5 accent-[var(--brand)]" required />
                    <span>{t.admin.publish.confirmTick}</span>
                  </label>
                  <FieldErrorFor name="confirmed" />
                  <SubmitButton size="lg" pendingLabel={t.common.loading} data-testid="publish-button">{t.admin.publish.publishButton}</SubmitButton>
                </ActionForm>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t.admin.publish.reconfirmTitle}</CardTitle>
              <CardDescription>{t.admin.publish.reconfirmBody}</CardDescription>
            </CardHeader>
            <CardContent>
              {p.has_unpublished_changes ? (
                <Alert variant="warning">{t.admin.publish.reconfirmBlocked}</Alert>
              ) : !p.current_snapshot_id ? (
                <Alert variant="info">{t.stockStatus.never}</Alert>
              ) : (
                <ActionForm action={reconfirmStock} className="space-y-3" testId="reconfirm-form">
                  <input type="hidden" name="confirmation" value={t.admin.publish.reconfirmDefault} />
                  <p className="rounded-lg bg-muted p-3 text-sm">{t.admin.publish.reconfirmDefault}</p>
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" name="confirmed" className="mt-1 size-5 accent-[var(--brand)]" required />
                    <span>{t.admin.publish.confirmTick}</span>
                  </label>
                  <SubmitButton variant="secondary" pendingLabel={t.common.loading} data-testid="reconfirm-button">{t.admin.publish.reconfirmButton}</SubmitButton>
                </ActionForm>
              )}
            </CardContent>
          </Card>

          {p.has_unpublished_changes && p.current_snapshot_id ? (
            <Card>
              <CardHeader>
                <CardTitle>{t.admin.publish.discardTitle}</CardTitle>
                <CardDescription>{t.admin.publish.discardBody}</CardDescription>
              </CardHeader>
              <CardContent>
                <ActionForm action={discardDraft} className="space-y-3" confirmMessage={t.admin.publish.discardBody}>
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" name="confirmed" className="mt-1 size-5" required />
                    <span>{t.admin.publish.discardBody}</span>
                  </label>
                  <SubmitButton variant="outline" pendingLabel={t.common.loading}>{t.admin.publish.discardButton}</SubmitButton>
                </ActionForm>
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : (
        <Alert variant="info">{t.admin.common.notAllowed}</Alert>
      )}

      <Card>
        <CardHeader><CardTitle>{t.admin.publish.history}</CardTitle></CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.stockStatus.never}</p>
          ) : (
            <ul className="divide-y divide-border" data-testid="publish-history">
              {history.map((h, i) => (
                <li key={h.id as string} className="flex flex-col gap-2 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      <Badge variant={h.kind === "publication" ? "default" : h.kind === "reconfirmation" ? "success" : "warning"}>
                        {t.admin.publish.kind[h.kind as "publication" | "reconfirmation" | "restore"]}
                      </Badge>
                      {formatDateTimeIST(h.published_at as string, locale)}
                      {i === 0 ? <Badge variant="neutral">Live</Badge> : null}
                    </p>
                    <p className="text-muted-foreground">
                      {t.admin.publish.by} {(h.published_by_name as string | null) ?? "—"} · {t.admin.publish.records}: {n(h.record_count as number)}
                      {h.kind === "publication" ? ` · +${h.added_count} / −${h.removed_count} / ~${h.changed_count}` : ""}
                    </p>
                  </div>
                  {ctx.role === "owner" && i > 0 && h.kind === "publication" ? (
                    <ActionForm action={restoreSnapshot} confirmMessage={t.admin.publish.restoreConfirm} className="flex items-center gap-2">
                      <input type="hidden" name="snapshot_id" value={h.id as string} />
                      <input type="hidden" name="confirmed" value="on" />
                      <SubmitButton variant="outline" size="sm">{t.admin.publish.restoreButton}</SubmitButton>
                    </ActionForm>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
