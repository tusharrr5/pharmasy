import "server-only";
import path from "node:path";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";

const FONT_DIR = path.join(process.cwd(), "assets", "fonts");
const FONTS = {
  latin: path.join(FONT_DIR, "NotoSans-Regular.ttf"),
  latinBold: path.join(FONT_DIR, "NotoSans-Bold.ttf"),
  deva: path.join(FONT_DIR, "NotoSansDevanagari-Regular.ttf"),
  devaBold: path.join(FONT_DIR, "NotoSansDevanagari-Bold.ttf"),
};

/** Error correction "Q" (25%) keeps the code readable when printed small, scuffed or photocopied. */
const QR_OPTS = { errorCorrectionLevel: "Q" as const, margin: 4 };

export async function qrPng(url: string, width = 1024): Promise<Buffer> {
  return QRCode.toBuffer(url, { ...QR_OPTS, type: "png", width, color: { dark: "#000000", light: "#FFFFFF" } });
}

export async function qrSvg(url: string): Promise<string> {
  return QRCode.toString(url, { ...QR_OPTS, type: "svg", color: { dark: "#000000", light: "#FFFFFF" } });
}

/** Draw a QR code as vector squares (sharp at any print size). */
function drawQr(doc: PDFKit.PDFDocument, url: string, x: number, y: number, size: number) {
  const qr = QRCode.create(url, { errorCorrectionLevel: QR_OPTS.errorCorrectionLevel });
  const n = qr.modules.size;
  const quiet = QR_OPTS.margin;
  const cell = size / (n + quiet * 2);
  doc.save();
  doc.rect(x, y, size, size).fill("#FFFFFF");
  // Merge horizontal runs and overlap slightly so no hairline seams appear between modules when printed.
  const bleed = cell * 0.04;
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!qr.modules.get(r, c)) {
        c++;
        continue;
      }
      const start = c;
      while (c < n && qr.modules.get(r, c)) c++;
      doc.rect(x + (start + quiet) * cell, y + (r + quiet) * cell, (c - start) * cell + bleed, cell + bleed);
    }
  }
  doc.fill("#000000");
  doc.restore();
}

const hasDevanagari = (s: string) => /[ऀ-ॿ]/.test(s);

function font(doc: PDFKit.PDFDocument, text: string, bold = false) {
  doc.font(hasDevanagari(text) ? (bold ? "deva-bold" : "deva") : bold ? "latin-bold" : "latin");
}

function newDoc(title: string) {
  const doc = new PDFDocument({ size: "A4", margin: 48, info: { Title: title, Producer: "Pharmacy disclosure template", Creator: "Pharmacy disclosure template" } });
  doc.registerFont("latin", FONTS.latin);
  doc.registerFont("latin-bold", FONTS.latinBold);
  doc.registerFont("deva", FONTS.deva);
  doc.registerFont("deva-bold", FONTS.devaBold);
  return doc;
}

function toBuffer(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.end();
  });
}

/** A single page with the QR code and its URL (for stickers or the printer). */
export async function qrPdf(url: string, name: string): Promise<Buffer> {
  const doc = newDoc(`QR code – ${name}`);
  const size = 360;
  const x = (doc.page.width - size) / 2;
  drawQr(doc, url, x, 120, size);
  font(doc, url);
  doc.fontSize(14).fillColor("#000000").text(url, 48, 500, { align: "center", width: doc.page.width - 96 });
  return toBuffer(doc);
}

export type PosterInput = {
  name: string;
  secondaryName?: string | null;
  licenceNumber?: string | null;
  url: string;
  logo?: Buffer | null;
  scanEn: string;
  scanHi: string;
  licenceLabel: string;
  demo?: boolean;
};

/**
 * A4 counter poster. Black on white only, so it prints correctly on any
 * monochrome printer and photocopies cleanly. No government emblems.
 */
export async function posterPdf(p: PosterInput): Promise<Buffer> {
  const doc = newDoc(`Counter poster – ${p.name}`);
  const W = doc.page.width;
  const H = doc.page.height;
  const inner = W - 96;
  doc.lineWidth(3).strokeColor("#000000").rect(24, 24, W - 48, H - 48).stroke();

  let y = 56;
  if (p.logo) {
    try {
      doc.image(p.logo, (W - 90) / 2, y, { fit: [90, 90], align: "center", valign: "center" });
      y += 100;
    } catch {
      // Unsupported logo image: the poster is still useful without it.
    }
  }
  font(doc, p.name, true);
  doc.fillColor("#000000").fontSize(28).text(p.name, 48, y, { align: "center", width: inner });
  y = doc.y + 4;
  if (p.secondaryName) {
    font(doc, p.secondaryName);
    doc.fontSize(14).text(p.secondaryName, 48, y, { align: "center", width: inner });
    y = doc.y + 4;
  }
  if (p.licenceNumber) {
    const line = `${p.licenceLabel}: ${p.licenceNumber}`;
    font(doc, line, true);
    doc.fontSize(14).text(line, 48, y, { align: "center", width: inner });
    y = doc.y;
  }
  y += 16;

  const qrSize = Math.min(340, H - y - 260);
  drawQr(doc, p.url, (W - qrSize) / 2, y, qrSize);
  y += qrSize + 12;

  font(doc, p.url, true);
  doc.fontSize(15).text(p.url, 48, y, { align: "center", width: inner, link: p.url, underline: false });
  y = doc.y + 18;

  font(doc, p.scanEn, true);
  doc.fontSize(17).text(p.scanEn, 64, y, { align: "center", width: W - 128, lineGap: 2 });
  y = doc.y + 10;
  font(doc, p.scanHi, true);
  doc.fontSize(17).text(p.scanHi, 64, y, { align: "center", width: W - 128, lineGap: 2 });

  if (p.demo) {
    const demo = "DEMO — fictional pharmacy for demonstration only";
    font(doc, demo, true);
    doc.fontSize(12).text(demo, 48, H - 70, { align: "center", width: inner });
  }
  return toBuffer(doc);
}
