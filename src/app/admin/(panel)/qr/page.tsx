import { Download } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { qrSvg } from "@/lib/qr";
import { publicSiteUrl } from "@/lib/site-url";

export default async function QrPage() {
  const ctx = await requireAdmin();
  const { t } = await getDictionary();
  const url = await publicSiteUrl(ctx);
  const svg = await qrSvg(url);
  const Q = t.admin.qr;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[28px] font-semibold leading-tight text-foreground sm:text-[32px]">{Q.title}</h1>
        <p className="text-sm text-muted-foreground">{Q.intro}</p>
      </div>
      {!ctx.pharmacy.website_url ? <Alert variant="info">{Q.noUrl}</Alert> : null}
      <Card>
        <CardContent className="flex flex-col items-center gap-4 pt-5 sm:flex-row sm:items-start">
          <div
            className="w-56 shrink-0 rounded-md border border-border bg-white p-2"
            role="img"
            aria-label={`QR code: ${url}`}
            // Generated locally by the qrcode library from a URL we control; contains only <svg>/<path>.
            dangerouslySetInnerHTML={{ __html: svg }}
          />
          <div className="space-y-3">
            <p className="text-sm">
              {Q.target}: <span className="font-semibold break-all" data-testid="qr-url">{url}</span>
            </p>
            <p className="text-sm">{t.qrPoster.scanEn}</p>
            <p className="text-sm" lang="hi">{t.qrPoster.scanHi}</p>
            <div className="flex flex-wrap gap-2">
              <a href="/admin/qr/png" className={buttonVariants({ variant: "outline" })} download><Download aria-hidden />{Q.png}</a>
              <a href="/admin/qr/pdf" className={buttonVariants({ variant: "outline" })} download><Download aria-hidden />{Q.pdf}</a>
              <a href="/admin/qr/poster" className={buttonVariants()} download data-testid="poster-link"><Download aria-hidden />{Q.poster}</a>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
