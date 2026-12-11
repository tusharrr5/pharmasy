import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/login-form";
import { LanguageSwitcher } from "@/components/site/language-switcher";
import { Alert } from "@/components/ui/alert";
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
    <main id="main" className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section className="relative hidden overflow-hidden bg-brand-deep text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div aria-hidden className="absolute -top-24 -right-24 size-96 rounded-full bg-white/5" />
        <div aria-hidden className="absolute -bottom-32 -left-16 size-80 rounded-full bg-white/5" />
        <p className="relative text-xs font-semibold uppercase tracking-[0.18em] text-brand-soft">{t.site.eyebrow}</p>
        <div className="relative space-y-4">
          <p className="font-display text-[40px] leading-[1.12] font-semibold">{t.site.heroTitle}</p>
          <p className="max-w-md text-[15px] leading-relaxed text-white/70">{t.site.heroBody}</p>
        </div>
        <p className="relative text-xs text-white/55">{t.common.notOfficial}</p>
      </section>
      <div className="flex flex-col justify-center gap-6 px-4 py-10 sm:px-8">
        <div className="mx-auto w-full max-w-sm space-y-6">
          <div className="flex justify-end">
            <LanguageSwitcher locale={locale} t={t} next={loginPath} />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-[30px] leading-tight font-semibold text-foreground">{t.admin.login.title}</h1>
            <p className="text-sm text-muted-foreground">{t.admin.login.help}</p>
          </div>
          <div className="space-y-4 rounded-xl border border-border bg-card p-6 shadow-[var(--shadow-card)]">
            {sp.loggedOut ? <Alert variant="success">{t.admin.login.loggedOut}</Alert> : null}
            {sp.error === "forbidden" ? <Alert variant="danger">{t.admin.login.forbidden}</Alert> : null}
            {sp.error === "no-pharmacy" ? <Alert variant="danger">{t.notFound.title}</Alert> : null}
            <LoginForm labels={{ email: t.admin.login.email, password: t.admin.login.password, submit: t.admin.login.submit, loading: t.common.loading }} />
          </div>
          <Link href="/" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand underline-offset-4 hover:underline">
            <ArrowLeft aria-hidden className="size-4" />
            {t.admin.viewWebsite}
          </Link>
        </div>
      </div>
    </main>
  );
}
