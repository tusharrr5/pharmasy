import { ActionForm, FieldErrorFor, SubmitButton } from "@/components/admin/action-form";
import { CheckField, TextField } from "@/components/admin/form-field";
import { Label, Select } from "@/components/ui/input";
import type { Dictionary } from "@/lib/i18n/en";
import type { ActionState } from "@/lib/validation/common";

export type LicenceDefaults = {
  id?: string;
  licence_number?: string;
  licence_type?: string | null;
  holder_name?: string;
  issue_date?: string | null;
  valid_until?: string | null;
  retention_details?: string | null;
  status?: string;
  licensing_authority?: string | null;
  display_order?: number;
  hasDocument?: boolean;
};

const STATUSES = ["active", "renewal_applied", "expired", "suspended", "cancelled", "superseded"] as const;

export function LicenceForm({
  action,
  t,
  d,
  owner,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  t: Dictionary;
  d: LicenceDefaults;
  owner: boolean;
}) {
  const L = t.licence;
  const A = t.admin.licences;
  return (
    <ActionForm action={action} className="space-y-4" testId="licence-form" encType="multipart/form-data">
      {d.id ? <input type="hidden" name="id" value={d.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="licence_number" label={L.number} defaultValue={d.licence_number} required maxLength={100} />
        <TextField name="licence_type" label={L.type} defaultValue={d.licence_type} maxLength={120} optionalLabel={t.common.optional} hint="e.g. Form 20 / Form 21" />
        <TextField name="holder_name" label={L.holder} defaultValue={d.holder_name} required maxLength={200} />
        <TextField name="licensing_authority" label={L.authority} defaultValue={d.licensing_authority} maxLength={200} optionalLabel={t.common.optional} />
        <TextField name="issue_date" label={L.issueDate} type="date" defaultValue={d.issue_date} optionalLabel={t.common.optional} />
        <TextField name="valid_until" label={L.validUntil} type="date" defaultValue={d.valid_until} optionalLabel={t.common.optional} />
        <div className="space-y-1">
          <Label htmlFor="status">{L.status} *</Label>
          <Select id="status" name="status" defaultValue={d.status ?? "active"}>
            {STATUSES.map((s) => <option key={s} value={s}>{L.statuses[s]}</option>)}
          </Select>
          <FieldErrorFor name="status" />
        </div>
        <TextField name="display_order" label={A.displayOrder} type="number" min={0} max={999} defaultValue={d.display_order ?? 0} />
      </div>
      <TextField name="retention_details" label={L.retention} defaultValue={d.retention_details} multiline maxLength={500} optionalLabel={t.common.optional} />
      <fieldset className="space-y-3 rounded-md border border-border p-3">
        <legend className="px-1 font-semibold">{A.document}</legend>
        <p className="text-sm text-muted-foreground">{A.documentHelp}</p>
        {d.hasDocument ? <p className="text-sm">{A.replaceDocument}</p> : null}
        <div className="space-y-1">
          <Label htmlFor="document">{A.document}</Label>
          <input id="document" name="document" type="file" accept="application/pdf,image/png,image/jpeg,image/webp" className="block w-full text-sm" aria-describedby="document-error" />
          <FieldErrorFor name="document" />
        </div>
        <CheckField name="redacted" label={A.redactedTick} />
        {owner ? <CheckField name="publish_document" label={A.publishTick} /> : <p className="text-xs text-muted-foreground">{A.ownerOnlyPublish}</p>}
      </fieldset>
      <CheckField name="confirm" label={t.admin.common.confirmChange} />
      <SubmitButton pendingLabel={t.common.loading}>{t.common.save}</SubmitButton>
    </ActionForm>
  );
}
