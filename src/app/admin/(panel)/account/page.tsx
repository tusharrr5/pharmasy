import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { TextField } from "@/components/admin/form-field";
import { Card, CardContent } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { changePassword } from "./actions";

export default async function AccountPage() {
  const ctx = await requireAdmin();
  const { t } = await getDictionary();
  const A = t.admin.account;
  return (
    <div className="max-w-md space-y-4">
      <h1 className="font-display text-[28px] font-semibold leading-tight text-foreground sm:text-[32px]">{A.title}</h1>
      <p className="text-sm text-muted-foreground">{ctx.user.email}</p>
      <Card>
        <CardContent className="pt-5">
          <ActionForm action={changePassword} className="space-y-4" resetOnSuccess testId="password-form">
            <TextField name="password" label={A.newPassword} type="password" autoComplete="new-password" required minLength={12} maxLength={200} hint={A.rules} />
            <TextField name="password_confirm" label={A.confirmPassword} type="password" autoComplete="new-password" required minLength={12} maxLength={200} />
            <SubmitButton pendingLabel={t.common.loading}>{t.common.save}</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>
    </div>
  );
}
