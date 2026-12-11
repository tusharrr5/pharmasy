"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { startTransition, useActionState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldHint, Input, Label, Select } from "@/components/ui/input";
import type { Dictionary } from "@/lib/i18n/en";
import { DOSAGE_FORMS } from "@/lib/inventory/fields";
import { type ActionState, initialActionState } from "@/lib/validation/common";
import { type MedicineInput, type MedicineValues, medicineSchema } from "@/lib/validation/schemas";

type Labels = Dictionary["admin"]["inventory"];

export function MedicineForm({
  action,
  defaults,
  labels,
  common,
  draftId,
  hospital,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  defaults: Partial<Record<keyof MedicineInput, string>>;
  labels: Labels;
  common: { save: string; loading: string; optional: string };
  draftId?: string;
  hospital: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, initialActionState);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<MedicineInput, unknown, MedicineValues>({ resolver: zodResolver(medicineSchema), defaultValues: { availability: "auto", ...defaults } as MedicineInput, mode: "onBlur" });

  useEffect(() => {
    for (const [k, v] of Object.entries(state.fieldErrors ?? {})) setError(k as keyof MedicineInput, { message: v });
  }, [state, setError]);

  const onValid = (_values: MedicineValues, e?: React.BaseSyntheticEvent) => {
    const form = e?.target as HTMLFormElement | undefined;
    if (!form) return;
    const fd = new FormData(form);
    startTransition(() => formAction(fd));
  };

  const field = (name: keyof MedicineInput, opts: { type?: string; inputMode?: "decimal" | "numeric" | "text"; hint?: string; list?: string; required?: boolean } = {}) => {
    const err = errors[name]?.message as string | undefined;
    return (
      <div className="space-y-1">
        <Label htmlFor={name}>
          {labels.fields[name as keyof Labels["fields"]]}
          {opts.required ? " *" : ""}
        </Label>
        <Input
          id={name}
          type={opts.type ?? "text"}
          inputMode={opts.inputMode}
          list={opts.list}
          aria-invalid={err ? true : undefined}
          aria-describedby={err ? `${name}-error` : opts.hint ? `${name}-hint` : undefined}
          {...register(name)}
        />
        {opts.hint ? <FieldHint id={`${name}-hint`}>{opts.hint}</FieldHint> : null}
        {err ? <p id={`${name}-error`} role="alert" className="text-sm font-medium text-danger">{err}</p> : null}
      </div>
    );
  };

  return (
    <form action={formAction} onSubmit={handleSubmit(onValid)} className="space-y-6" noValidate data-testid="medicine-form">
      {state.message ? <Alert variant={state.ok ? "success" : "danger"}><span data-testid="action-message">{state.message}</span></Alert> : null}
      {draftId ? <input type="hidden" name="draft_id" value={draftId} /> : null}
      <datalist id="dosage-forms">{DOSAGE_FORMS.map((f) => <option key={f} value={f} />)}</datalist>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-base font-semibold">{labels.fields.name}</legend>
        {field("name", { required: true })}
        {field("generic_name")}
        {field("brand_name")}
        {field("manufacturer")}
        {field("strength")}
        {field("dosage_form", { list: "dosage-forms" })}
        {field("pack_size")}
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-base font-semibold">{labels.fields.quantity}</legend>
        {field("batch_number")}
        {field("expiry_date", { type: "date" })}
        {field("quantity", { inputMode: "decimal", hint: labels.quantityHelp })}
        {field("stock_unit")}
        <div className="space-y-1">
          <Label htmlFor="availability">{labels.fields.availability}</Label>
          <Select id="availability" {...register("availability")}>
            <option value="auto">{labels.availabilityAuto}</option>
            <option value="in_stock">In stock / स्टॉक में</option>
            <option value="low_stock">Low stock / कम स्टॉक</option>
            <option value="out_of_stock">Out of stock / स्टॉक में नहीं</option>
          </Select>
        </div>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-2 text-base font-semibold">{labels.fields.mrp}</legend>
        {field("mrp", { inputMode: "decimal" })}
        {field("selling_price", { inputMode: "decimal" })}
        {field("purchase_price", { inputMode: "decimal", hint: hospital ? undefined : common.optional })}
        {field("ptr", { inputMode: "decimal" })}
        {field("ptc", { inputMode: "decimal" })}
        {field("price_unit", { hint: labels.priceUnitHelp })}
      </fieldset>

      <Button type="submit" size="lg" disabled={pending} data-testid="save-medicine">
        {pending ? common.loading : common.save}
      </Button>
    </form>
  );
}
