import type { Metadata, Viewport } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import { getLocale } from "@/lib/i18n";
import "./globals.css";

// Inter for interface, data and forms; Playfair Display for editorial headings only.
// "optional" avoids late re-paints (LCP/CLS); next/font adds size-matched fallbacks.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "optional" });
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-playfair", display: "optional", weight: ["500", "600"] });
// Hindi uses the device's own Devanagari font (Android: Noto Sans Devanagari, iOS/macOS: Kohinoor
// Devanagari, Windows: Nirmala UI). Shipping a ~100 KB web font for it delayed first paint of Hindi
// text on slow connections with no visible benefit. PDFs/posters embed their own Noto fonts.

export const metadata: Metadata = {
  title: { default: "Pharmacy information", template: "%s" },
  description: "Licensed pharmacy information, pharmacist details and medicine stock list.",
  robots: { index: true, follow: true },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#104b38",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale} className={`${inter.variable} ${playfair.variable}`}>
      <body className="min-h-dvh font-sans antialiased">{children}</body>
    </html>
  );
}
