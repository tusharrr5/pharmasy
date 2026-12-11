import type { Metadata, Viewport } from "next";
import { Noto_Sans } from "next/font/google";
import { getLocale } from "@/lib/i18n";
import "./globals.css";

const notoSans = Noto_Sans({ subsets: ["latin"], variable: "--font-noto-sans", display: "optional", weight: ["400", "500", "600", "700"] });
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
  themeColor: "#0b5d3b",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale} className={notoSans.variable}>
      <body className="min-h-dvh font-sans antialiased">{children}</body>
    </html>
  );
}
