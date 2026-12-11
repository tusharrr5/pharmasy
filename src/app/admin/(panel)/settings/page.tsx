import { ActionForm, FieldErrorFor, SubmitButton } from "@/components/admin/action-form";
import { CheckField, TextField } from "@/components/admin/form-field";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { isOwner, requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { publicStorageUrl } from "@/lib/supabase/public";
import type { BusinessHour } from "@/lib/supabase/types";
import { saveSettings } from "./actions";

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

export default async function SettingsPage() {
  const ctx = await requireAdmin(["owner", "manager"]);
  const { t } = await getDictionary();
  const p = ctx.pharmacy;
  const S = t.admin.settings;
  const F = S.fields;
  const hours = new Map((p.business_hours as BusinessHour[]).map((h) => [h.day, h]));
  const logoUrl = publicStorageUrl("public-assets", p.logo_path);
  const heroUrl = publicStorageUrl("public-assets", p.hero_image_path);
  const owner = isOwner(ctx.role);
  const opt = t.common.optional;

  return (
    <div className="space-y-5">
      <h1 className="font-display text-[28px] font-semibold leading-tight text-foreground sm:text-[32px]">{S.title}</h1>
      <ActionForm action={saveSettings} className="space-y-5" testId="settings-form" encType="multipart/form-data">
        <Card>
          <CardHeader><CardTitle>{S.profile}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField name="legal_name" label={F.legal_name} defaultValue={p.legal_name} required maxLength={200} />
              <TextField name="display_name" label={F.display_name} defaultValue={p.display_name} maxLength={200} />
              <div className="space-y-1">
                <Label htmlFor="pharmacy_type">{F.pharmacy_type} *</Label>
                <Select id="pharmacy_type" name="pharmacy_type" defaultValue={p.pharmacy_type} aria-describedby="pharmacy_type-hint">
                  <option value="retail">{S.typeRetail}</option>
                  <option value="hospital">{S.typeHospital}</option>
                </Select>
                <p id="pharmacy_type-hint" className="text-xs text-muted-foreground">{S.typeChangeWarning}</p>
              </div>
              <TextField name="institution_name" label={F.institution_name} defaultValue={p.institution_name} maxLength={200} optionalLabel={opt} />
              <TextField name="address_line1" label={F.address_line1} defaultValue={p.address_line1} required maxLength={300} />
              <TextField name="address_line2" label={F.address_line2} defaultValue={p.address_line2} maxLength={300} optionalLabel={opt} />
              <TextField name="locality" label={F.locality} defaultValue={p.locality} maxLength={120} optionalLabel={opt} />
              <TextField name="city" label={F.city} defaultValue={p.city} required maxLength={120} />
              <TextField name="district" label={F.district} defaultValue={p.district} required maxLength={120} />
              <TextField name="state" label={F.state} defaultValue={p.state} required maxLength={120} />
              <TextField name="pin_code" label={F.pin_code} defaultValue={p.pin_code} required inputMode="numeric" maxLength={6} />
              <TextField name="phone" label={F.phone} type="tel" defaultValue={p.phone} maxLength={20} optionalLabel={opt} />
              <TextField name="alternate_phone" label={F.alternate_phone} type="tel" defaultValue={p.alternate_phone} maxLength={20} optionalLabel={opt} />
              <TextField name="email" label={F.email} type="email" defaultValue={p.email} maxLength={254} optionalLabel={opt} />
              <TextField name="maps_url" label={F.maps_url} type="url" defaultValue={p.maps_url} maxLength={1000} optionalLabel={opt} />
              <TextField name="website_url" label={F.website_url} type="url" defaultValue={p.website_url} maxLength={300} optionalLabel={opt} />
              <div className="space-y-1">
                <Label htmlFor="default_language">{F.default_language}</Label>
                <Select id="default_language" name="default_language" defaultValue={p.default_language}>
                  <option value="en">English</option>
                  <option value="hi">हिन्दी</option>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>{S.hours}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {DAY_ORDER.map((day) => {
              const h = hours.get(day);
              return (
                <fieldset key={day} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[8rem_1fr_1fr_auto]">
                  <legend className="sr-only">{t.contact.days[day]}</legend>
                  <span className="col-span-2 font-medium sm:col-span-1 sm:pb-2" aria-hidden>{t.contact.days[day]}</span>
                  <div className="space-y-1">
                    <Label htmlFor={`day_${day}_open`} className="text-xs">{S.opens}</Label>
                    <Input id={`day_${day}_open`} name={`day_${day}_open`} type="time" defaultValue={h?.open ?? ""} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`day_${day}_close`} className="text-xs">{S.closes}</Label>
                    <Input id={`day_${day}_close`} name={`day_${day}_close`} type="time" defaultValue={h?.close ?? ""} aria-describedby={`day_${day}_close-error`} />
                    <FieldErrorFor name={`day_${day}_close`} />
                  </div>
                  <label className="flex items-center gap-2 pb-2 text-sm">
                    <input type="checkbox" name={`day_${day}_closed`} value="on" defaultChecked={h?.closed} className="size-4" />
                    {S.closed}
                  </label>
                </fieldset>
              );
            })}
            <FieldErrorFor name="business_hours" />
            <TextField name="hours_note" label={F.hours_note} defaultValue={p.hours_note} maxLength={300} optionalLabel={opt} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>{S.branding}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt={S.logo} className="h-20 w-20 rounded-md border border-border object-contain" />
            ) : null}
            <div className="space-y-1">
              <Label htmlFor="logo">{S.logo}</Label>
              <input id="logo" name="logo" type="file" accept="image/png,image/jpeg,image/webp" className="block w-full text-sm" aria-describedby="logo-hint logo-error" />
              <p id="logo-hint" className="text-xs text-muted-foreground">{S.logoHelp}</p>
              <FieldErrorFor name="logo" />
            </div>
            {logoUrl ? <CheckField name="remove_logo" label={S.removeLogo} /> : null}
            <div className="space-y-2 border-t border-border pt-4">
              {heroUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={heroUrl} alt={S.heroImage} className="h-24 w-40 rounded-md border border-border object-cover" />
              ) : null}
              <div className="space-y-1">
                <Label htmlFor="hero_image">{S.heroImage}</Label>
                <input id="hero_image" name="hero_image" type="file" accept="image/png,image/jpeg,image/webp" className="block w-full text-sm" aria-describedby="hero_image-hint hero_image-error" />
                <p id="hero_image-hint" className="text-xs text-muted-foreground">{S.heroImageHelp}</p>
                <FieldErrorFor name="hero_image" />
              </div>
              {heroUrl ? <CheckField name="remove_hero_image" label={S.removeHeroImage} /> : null}
            </div>
            <div className="flex flex-wrap gap-6">
              <div className="space-y-1">
                <Label htmlFor="brand_primary">{S.primaryColour}</Label>
                <input id="brand_primary" name="brand_primary" type="color" defaultValue={p.brand_primary} className="h-11 w-20 rounded border border-border" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="brand_secondary">{S.secondaryColour}</Label>
                <input id="brand_secondary" name="brand_secondary" type="color" defaultValue={p.brand_secondary} className="h-11 w-20 rounded border border-border" />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">{S.contrastNote}</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3 pt-5">
            {owner ? (
              <CheckField name="is_published" label={S.publishedToggle} defaultChecked={p.is_published} />
            ) : (
              <>
                <input type="hidden" name="is_published" value={p.is_published ? "on" : ""} />
                <p className="text-sm">{S.publishedToggle}: {p.is_published ? t.common.yes : t.common.no}</p>
              </>
            )}
            {!p.is_published ? <Alert variant="warning">{S.notPublishedYet}</Alert> : null}
            <CheckField name="confirm" label={t.admin.common.confirmChange} />
            <SubmitButton pendingLabel={t.common.loading}>{t.common.save}</SubmitButton>
          </CardContent>
        </Card>
      </ActionForm>
    </div>
  );
}
