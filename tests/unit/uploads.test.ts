import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { UploadError, pdfHasActiveContent, prepareUpload, sniffType } from "@/lib/uploads";

const file = (bytes: Uint8Array | Buffer, name = "f", type = "application/octet-stream") => new File([new Uint8Array(bytes)], name, { type });

describe("upload validation", () => {
  it("identifies files by content, not by name or declared type", () => {
    expect(sniffType(new TextEncoder().encode("%PDF-1.7\n"))).toBe("application/pdf");
    expect(sniffType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffType(new TextEncoder().encode("<html><script>"))).toBeNull();
    expect(sniffType(new TextEncoder().encode("MZ\x90\x00"))).toBeNull();
  });

  it("rejects an HTML file renamed to .png", async () => {
    await expect(prepareUpload(file(new TextEncoder().encode("<svg onload=alert(1)>"), "logo.png", "image/png"), "logo")).rejects.toBeInstanceOf(UploadError);
  });

  it("rejects PDFs with scripts or launch actions", async () => {
    expect(pdfHasActiveContent(new TextEncoder().encode("%PDF-1.4 1 0 obj << /OpenAction 2 0 R >> endobj"))).toBe(true);
    expect(pdfHasActiveContent(new TextEncoder().encode("%PDF-1.4 << /S /JavaScript /JS (app.alert(1)) >>"))).toBe(true);
    expect(pdfHasActiveContent(new TextEncoder().encode("%PDF-1.4 << /Type /Page /MediaBox [0 0 595 842] >>"))).toBe(false);
    await expect(prepareUpload(file(new TextEncoder().encode("%PDF-1.4 << /Launch /F (cmd.exe) >>")), "document")).rejects.toMatchObject({ reason: "unsafe" });
  });

  it("does not accept a PDF as a photo", async () => {
    await expect(prepareUpload(file(new TextEncoder().encode("%PDF-1.4 ok")), "photo")).rejects.toMatchObject({ reason: "type" });
  });

  it("enforces size limits before decoding", async () => {
    await expect(prepareUpload(file(new Uint8Array(2 * 1024 * 1024 + 1)), "photo")).rejects.toMatchObject({ reason: "too_large" });
  });

  it("re-encodes photos, stripping EXIF/GPS metadata", async () => {
    const withExif = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#888" } })
      .jpeg()
      .withMetadata({ exif: { IFD0: { Copyright: "SECRET-OWNER-NAME", Artist: "home address" } } })
      .toBuffer();
    expect(withExif.includes(Buffer.from("SECRET-OWNER-NAME"))).toBe(true);
    const out = await prepareUpload(file(withExif, "p.jpg", "image/jpeg"), "photo");
    expect(out.contentType).toBe("image/jpeg");
    expect(out.bytes.includes(Buffer.from("SECRET-OWNER-NAME"))).toBe(false);
    const meta = await sharp(out.bytes).metadata();
    expect(meta.exif).toBeUndefined();
  });

  it("stores logos as PNG and bounds their size", async () => {
    const big = await sharp({ create: { width: 2000, height: 1000, channels: 4, background: "#0B5D3B" } }).webp().toBuffer();
    const out = await prepareUpload(file(big, "logo.webp", "image/webp"), "logo");
    const meta = await sharp(out.bytes).metadata();
    expect(meta.format).toBe("png");
    expect(meta.width).toBeLessThanOrEqual(512);
  });
});
