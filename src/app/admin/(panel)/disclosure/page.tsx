import { ActionForm, FieldErrorFor, SubmitButton } from "@/components/admin/action-form";
import { CheckField, TextField } from "@/components/admin/form-field";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Select } from "@/components/ui/input";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { PUBLIC_FIELD_OPTIONS } from "@/lib/inventory/fields";
import { saveDisclosure } from "./actions";

export default async function DisclosureSettingsPage() {
  const ctx = await requireAdmin(["owner", "manager"]);
  const { t } = await getDictionary();
  const D = t.admin.disclosureSettings;
  const [{ data: s }, { data: r }] = await Promise.all([
    ctx.supabase.from("pharmacy_settings").select("*").eq("pharmacy_id", ctx.pharmacy.id).single(),
    ctx.supabase.from("reminder_settings").select("*").eq("pharmacy_id", ctx.pharmacy.id).single(),
  ]);
  const fields = new Set((s?.public_inventory_fields as string[]) ?? []);
  const hospital = ctx.pharmacy.pharmacy_type === "hospital";

  return (
    <div className="space-y-5">
      <h1 className="font-display text-[28px] font-semibold leading-tight text-foreground sm:text-[32px]">{D.title}</h1>
      <ActionForm action={saveDisclosure} className="space-y-5" testId="disclosure-form">
        <Card>
          <CardHeader><CardTitle>{D.fields}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">{D.fieldsHelp}</p>
            {hospital ? <Alert variant="info">{D.hospitalHint}</Alert> : null}
            <fieldset>
              <legend className="sr-only">{D.fields}</legend>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {PUBLIC_FIELD_OPTIONS.map((f) => (
                  <label key={f} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="public_inventory_fields" value={f} defaultChecked={fields.has(f)} className="size-4" />
                    {D.publicFieldLabels[f]}
                  </label>
                ))}
              </div>
              <FieldErrorFor name="public_inventory_fields" />
            </fieldset>
            <div className="max-w-xs">
              <TextField name="low_stock_threshold" label={D.lowStock} type="number" min={0} max={100000} defaultValue={(s?.low_stock_threshold as number) ?? 10} />
              <TextField name="near_expiry_days" label={D.nearExpiry} type="number" min={0} max={365} defaultValue={(s?.near_expiry_days as number) ?? 60} hint={D.nearExpiryHelp} />
            </div>
            <CheckField name="show_price_list" label={D.showPriceList} defaultChecked={Boolean(s?.show_price_list)} />
            <TextField name="price_list_note" label={D.priceNote} multiline maxLength={1000} defaultValue={s?.price_list_note as string | null} optionalLabel={t.common.optional} />
            <TextField name="disclosure_note" label={D.disclosureNote} multiline maxLength={2000} defaultValue={s?.disclosure_note as string | null} optionalLabel={t.common.optional} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{D.reminders}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField name="update_interval_days" label={D.interval} type="number" min={1} max={31} defaultValue={(r?.update_interval_days as number) ?? 7} />
              <div className="space-y-1">
                <Label htmlFor="reminder_weekday">{D.weekday}</Label>
                <Select id="reminder_weekday" name="reminder_weekday" defaultValue={String(r?.reminder_weekday ?? 1)}>
                  {D.weekdays.map((d, i) => <option key={i} value={i}>{d}</option>)}
                </Select>
              </div>
            </div>
            <CheckField name="reminders_enabled" label={D.remindersEnabled} defaultChecked={Boolean(r?.enabled)} />
            <TextField name="notify_emails" label={D.emails} type="text" maxLength={1500} defaultValue={((r?.notify_emails as string[]) ?? []).join(", ")} autoComplete="off" />
            <p className="text-xs text-muted-foreground">{D.emailNote}</p>
          </CardContent>
        </Card>
        <SubmitButton pendingLabel={t.common.loading}>{t.common.save}</SubmitButton>
      </ActionForm>
    </div>
  );
}
