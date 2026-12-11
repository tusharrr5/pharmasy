import jsQR from "jsqr";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { en } from "@/lib/i18n/en";
import { hi } from "@/lib/i18n/hi";
import { posterPdf, qrPdf, qrPng, qrSvg } from "@/lib/qr";

async function decode(png: Buffer) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data ?? null;
}

describe("QR codes", () => {
  const url = "https://sharma-demo.example.com/";

  it("PNG decodes back to the exact URL and is pure black/white", async () => {
    const png = await qrPng(url, 512);
    expect(await decode(png)).toBe(url);
    const { data } = await sharp(png).greyscale().raw().toBuffer({ resolveWithObject: true });
    const levels = new Set(data);
    expect([...levels].every((v) => v === 0 || v === 255)).toBe(true);
  });

  it("still decodes after a small, low-quality print-like downscale", async () => {
    const png = await qrPng(url, 512);
    const small = await sharp(png).resize(160).blur(0.6).png().toBuffer();
    expect(await decode(small)).toBe(url);
  });

  it("SVG contains only drawing elements", async () => {
    const svg = await qrSvg(url);
    expect(svg).toMatch(/^<svg/);
    expect(svg).not.toMatch(/<script|on\w+=/i);
  });

  it("PDF and A4 poster are produced with embedded fonts", async () => {
    const pdf = await qrPdf(url, "Test");
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    const poster = await posterPdf({ name: "Sharma Medical Store — Demo", licenceNumber: "DEMO-1", url, scanEn: en.qrPoster.scanEn, scanHi: en.qrPoster.scanHi, licenceLabel: "Drug Licence No.", demo: true });
    const text = poster.toString("latin1");
    expect(text).toMatch(/\/MediaBox \[0 0 595\.28 841\.89\]/); // A4
    expect(text).toMatch(/NotoSansDevanagari/);
    expect(text).not.toMatch(/\/DeviceRGB[^]*?\/(?:Separation|ICCBased)/);
  });

  it("poster wording is exactly as required, in both dictionaries", () => {
    expect(en.qrPoster.scanEn).toBe("Scan to view pharmacy information, pharmacist details, medicine stock and applicable prices.");
    expect(en.qrPoster.scanHi).toBe("फार्मेसी की जानकारी, फार्मासिस्ट का विवरण, दवाओं का स्टॉक और लागू मूल्य देखने के लिए स्कैन करें।");
    expect(hi.qrPoster).toEqual(en.qrPoster);
  });
});
