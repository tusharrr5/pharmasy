import { Languages } from "lucide-react";
import { setLanguage } from "@/app/actions/language";
import type { Locale } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/en";

/** Works without JavaScript: a plain form posting to a server action. */
export function LanguageSwitcher({ locale, t, next }: { locale: Locale; t: Dictionary; next: string }) {
  const target: Locale = locale === "en" ? "hi" : "en";
  return (
    <form action={setLanguage}>
      <input type="hidden" name="lang" value={target} />
      <input type="hidden" name="next" value={next} />
      <button
        type="submit"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-semibold text-foreground hover:bg-muted"
        data-testid="language-switch"
      >
        <Languages aria-hidden className="size-4" />
        <span lang={target}>{t.meta.switchTo}</span>
        <span className="sr-only"> ({t.meta.switchLabel})</span>
      </button>
    </form>
  );
}
