import Link from "next/link";
import { getDictionary } from "@/lib/i18n";

export default async function NotFound() {
  const { t } = await getDictionary();
  return (
    <main id="main" className="mx-auto flex min-h-[60dvh] max-w-lg flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="text-2xl font-bold">{t.notFound.title}</h1>
      <p className="text-muted-foreground">{t.notFound.body} {t.unpublished.body}</p>
      <Link href="/" className="font-semibold text-brand underline">{t.notFound.home}</Link>
    </main>
  );
}
