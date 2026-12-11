import { FieldErrorFor } from "@/components/admin/action-form";
import { Input, Label, Textarea } from "@/components/ui/input";

/** Labelled input wired to ActionForm field errors (server-rendered, works without JS). */
export function TextField({
  name,
  label,
  defaultValue,
  required,
  type = "text",
  hint,
  multiline,
  optionalLabel,
  ...rest
}: {
  name: string;
  label: string;
  defaultValue?: string | number | null;
  required?: boolean;
  type?: string;
  hint?: string;
  multiline?: boolean;
  optionalLabel?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "defaultValue" | "name" | "type">) {
  const describedBy = [hint ? `${name}-hint` : null, `${name}-error`].filter(Boolean).join(" ");
  return (
    <div className="space-y-1">
      <Label htmlFor={name}>
        {label}
        {required ? " *" : optionalLabel ? <span className="font-normal text-muted-foreground"> ({optionalLabel})</span> : null}
      </Label>
      {multiline ? (
        <Textarea id={name} name={name} defaultValue={defaultValue ?? ""} aria-describedby={describedBy} rows={3} maxLength={rest.maxLength} />
      ) : (
        <Input id={name} name={name} type={type} defaultValue={defaultValue ?? ""} required={required} aria-describedby={describedBy} {...rest} />
      )}
      {hint ? <p id={`${name}-hint`} className="text-xs text-muted-foreground">{hint}</p> : null}
      <FieldErrorFor name={name} />
    </div>
  );
}

export function CheckField({ name, label, defaultChecked, disabled }: { name: string; label: string; defaultChecked?: boolean; disabled?: boolean }) {
  return (
    <div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name={name} value="on" defaultChecked={defaultChecked} disabled={disabled} className="mt-0.5 size-4 shrink-0" aria-describedby={`${name}-error`} />
        <span>{label}</span>
      </label>
      <FieldErrorFor name={name} />
    </div>
  );
}
