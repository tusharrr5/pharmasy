/** Replace {placeholders} in a translated string. */
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, key: string) => (key in vars ? String(vars[key]) : m));
}

const numberFormatters = { en: new Intl.NumberFormat("en-IN"), hi: new Intl.NumberFormat("hi-IN") };
export function formatNumber(n: number, locale: "en" | "hi" = "en"): string {
  return numberFormatters[locale].format(n);
}
