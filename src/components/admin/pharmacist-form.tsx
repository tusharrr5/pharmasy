import { ActionForm, FieldErrorFor, SubmitButton } from "@/components/admin/action-form";
import { CheckField, TextField } from "@/components/admin/form-field";
import { Alert } from "@/components/ui/alert";
import { Label } from "@/components/ui/input";
import type { Dictionary } from "@/lib/i18n/en";
import type { ActionState } from "@/lib/validation/common";

export type PharmacistDefaults = {
  id?: string;
  full_name?: string;
  registration_number?: string;
  council_name?: string | null;
  qualification?: string | null;
  photo_taken_on?: string | null;
  appointed_on?: string | null;
  is_primary?: boolean;
  display_order?: number;
  photoUrl?: string | null;
};

export function PharmacistForm({ action, t, d }: { action: (prev: ActionState, fd: FormData) => Promise<ActionState>; t: Dictionary; d: PharmacistDefaults }) {
  const P = t.pharmacist;
  const A = t.admin.pharmacists;
  return (
    <ActionForm action={action} className="space-y-4" testId="pharmacist-form" encType="multipart/form-data">
      {d.id ? <input type="hidden" name="id" value={d.id} /> : null}
      <Alert variant="warning">{A.privacyNote}</Alert>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="full_name" label={P.name} defaultValue={d.full_name} required maxLength={200} autoComplete="off" />
        <TextField name="registration_number" label={P.registration} defaultValue={d.registration_number} required maxLength={100} autoComplete="off" />
        <TextField name="council_name" label={P.council} defaultValue={d.council_name} maxLength={200} optionalLabel={t.common.optional} hint="e.g. Uttar Pradesh State Pharmacy Council" />
        <TextField name="qualification" label={P.qualification} defaultValue={d.qualification} maxLength={200} optionalLabel={t.common.optional} hint="e.g. D.Pharm" />
        <TextField name="appointed_on" label={A.appointedOn} type="date" defaultValue={d.appointed_on} optionalLabel={t.common.optional} />
        <TextField name="display_order" label={A.displayOrder} type="number" min={0} max={999} defaultValue={d.display_order ?? 0} />
      </div>
      <fieldset className="space-y-3 rounded-md border border-border p-3">
        <legend className="px-1 font-semibold">{A.photo}</legend>
        {d.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={d.photoUrl} alt={P.photoOf.replace("{name}", d.full_name ?? "")} className="h-32 w-28 rounded-md border border-border object-cover" />
        ) : null}
        <div className="space-y-1">
          <Label htmlFor="photo">{A.photo}</Label>
          <input id="photo" name="photo" type="file" accept="image/png,image/jpeg,image/webp" className="block w-full text-sm" aria-describedby="photo-hint photo-error" />
          <p id="photo-hint" className="text-xs text-muted-foreground">{A.photoHelp}</p>
          <FieldErrorFor name="photo" />
        </div>
        <TextField name="photo_taken_on" label={A.photoTakenOn} type="date" defaultValue={d.photo_taken_on} optionalLabel={t.common.optional} />
        {d.photoUrl ? <CheckField name="remove_photo" label={A.removePhoto} /> : null}
      </fieldset>
      <CheckField name="is_primary" label={A.primaryTick} defaultChecked={d.is_primary} />
      <CheckField name="confirm" label={t.admin.common.confirmChange} />
      <SubmitButton pendingLabel={t.common.loading}>{t.common.save}</SubmitButton>
    </ActionForm>
  );
}
