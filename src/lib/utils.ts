import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Only allow same-site relative paths as redirect targets. */
export function safeRedirectPath(path: unknown, fallback = "/"): string {
  if (typeof path !== "string") return fallback;
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) return fallback;
  if (/[\r\n]/.test(path)) return fallback;
  return path.slice(0, 500);
}

/** Choose readable text colour (#fff or slate) for a background hex colour (WCAG relative luminance). */
export function readableTextOn(hex: string): "#ffffff" | "#0f172a" {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return "#ffffff";
  const n = parseInt(m[1] as string, 16);
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
  const contrastWhite = 1.05 / (L + 0.05);
  const contrastDark = (L + 0.05) / (0.0137 + 0.05);
  return contrastWhite >= contrastDark ? "#ffffff" : "#0f172a";
}

export function isHexColour(v: unknown): v is string {
  return typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export const DEFAULT_BRAND = "#104B38";
export const DEFAULT_BRAND_SOFT = "#DCEBE1";

/**
 * CSS variables for a pharmacy's brand. If the chosen primary colour is too
 * light to be readable on white (WCAG AA 4.5:1), the default green is used for
 * text and buttons so that accessibility is never compromised by branding.
 */
export function brandStyle(primary: string | null | undefined, secondary: string | null | undefined): Record<string, string> {
  const p = isHexColour(primary) && contrastRatio(primary, "#ffffff") >= 4.5 ? primary : DEFAULT_BRAND;
  const s = isHexColour(secondary) && contrastRatio(p, secondary) >= 4.5 ? secondary : DEFAULT_BRAND_SOFT;
  return { "--brand": p, "--brand-soft": s, "--brand-foreground": readableTextOn(p), "--ring": p };
}
