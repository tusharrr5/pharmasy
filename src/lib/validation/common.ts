import { z } from "zod";
import { parseRupeesToPaise } from "@/lib/money";

/** Trimmed optional text: empty string -> null. Rejects control characters. */
export const optText = (max: number) =>
  z
    .string()
    .max(max * 4)
    .transform((v) => v.replace(/\s+/g, " ").trim())
    .pipe(z.string().max(max, `Maximum ${max} characters`))
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

export const reqText = (max: number, min = 1) =>
  z
    .string({ error: "Required" })
    .transform((v) => v.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(min, min > 1 ? `Minimum ${min} characters` : "Required").max(max, `Maximum ${max} characters`));

/** No leading formula characters in values that may end up in spreadsheets. */
export const safeText = <T extends z.ZodType<string | null>>(schema: T): T =>
  schema.refine((v) => v === null || !/^[=+@\t\r]/.test(v as string), "Cannot start with = + or @") as T;

export const optDate = z
  .string()
  .optional()
  .transform((v) => (v ? v.trim() : ""))
  .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Use the date picker (YYYY-MM-DD)")
  .refine((v) => v === "" || !Number.isNaN(new Date(`${v}T00:00:00Z`).getTime()), "Invalid date")
  .transform((v) => (v === "" ? null : v));

export const rupees = z
  .string()
  .optional()
  .transform((v, ctx) => {
    const r = parseRupeesToPaise(v ?? "");
    if (!r.ok) {
      ctx.addIssue({ code: "custom", message: r.error });
      return z.NEVER;
    }
    return r.paise;
  });

export const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.literal("1"), z.literal(""), z.boolean()])
  .optional()
  .transform((v) => v === true || v === "on" || v === "true" || v === "1");

export const uuid = z.uuid();

export type ActionState = {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Changes on every submission so that clients can react to repeated results. */
  at?: number;
};

export const initialActionState: ActionState = { ok: false };

export function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (key && !out[key]) out[key] = issue.message;
  }
  return out;
}

export function formDataObject(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string" && !k.startsWith("$ACTION")) out[k] = v;
  return out;
}
