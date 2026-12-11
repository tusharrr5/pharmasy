import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/login-form";
import { LanguageSwitcher } from "@/components/site/language-switcher";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { getAdminContext } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "Owner login", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await getAdminContext();
  if (ctx.ok) redirect("/admin");
  const { t, locale } = await getDictionary();
  const loginPath = sp.loggedOut ? "/admin/login?loggedOut=1" : "/admin/login";
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4 py-10">
      <div className="flex justify-end">
        <LanguageSwitcher locale={locale} t={t} next={loginPath} />
      </div>
      <Card>
        <CardHeader>
          <h1 className="text-xl font-semibold">{t.admin.login.title}</h1>
        </CardHeader>
        <CardContent className="space-y-4">
          {sp.loggedOut ? <Alert variant="success">{t.admin.login.loggedOut}</Alert> : null}
          {sp.error === "forbidden" ? <Alert variant="danger">{t.admin.login.forbidden}</Alert> : null}
          {sp.error === "no-pharmacy" ? <Alert variant="danger">{t.notFound.title}</Alert> : null}
          <LoginForm labels={{ email: t.admin.login.email, password: t.admin.login.password, submit: t.admin.login.submit, loading: t.common.loading }} />
          <p className="text-xs text-muted-foreground">{t.admin.login.help}</p>
        </CardContent>
      </Card>
      <Link href="/" className="text-center text-sm text-brand underline">{t.nav.home}</Link>
    </main>
  );
}
