import { Suspense } from "react";
import { setLanguage } from "@/app/actions/language";
import { CurrentPathInput } from "@/components/site/current-path-input";
import type { Locale } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/en";
import { cn } from "@/lib/utils";

const OPTIONS: Array<{ value: Locale; label: string }> = [
  { value: "en", label: "English" },
  { value: "hi", label: "हिंदी" },
];

/**
 * English / हिंदी segmented selector. Works without JavaScript: each option is a submit
 * button of a plain form posting to a server action.
 */
export function LanguageSwitcher({ locale, t, next, className }: { locale: Locale; t: Dictionary; next: string; className?: string }) {
  return (
    <form action={setLanguage} className={className}>
      <Suspense fallback={<input type="hidden" name="next" value={next} />}>
        <CurrentPathInput fallback={next} />
      </Suspense>
      <div role="group" aria-label={t.site.language} className="inline-flex rounded-lg border border-border bg-card p-0.5">
        {OPTIONS.map((o) => {
          const current = o.value === locale;
          return (
            <button
              key={o.value}
              type="submit"
              name="lang"
              value={o.value}
              lang={o.value}
              aria-pressed={current}
              data-testid={current ? undefined : "language-switch"}
              className={cn(
                "min-h-10 rounded-md px-2.5 text-sm font-medium transition-colors duration-200 sm:px-3",
                current ? "bg-brand-tint text-brand" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </form>
  );
}
