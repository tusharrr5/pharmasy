import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";

export type UploadKind = "logo" | "photo" | "hero" | "document";

export class UploadError extends Error {
  constructor(public reason: "too_large" | "type" | "unsafe" | "empty") {
    super(reason);
  }
}

const LIMITS: Record<UploadKind, number> = {
  logo: 2 * 1024 * 1024,
  photo: 2 * 1024 * 1024,
  hero: 4 * 1024 * 1024,
  document: 5 * 1024 * 1024,
};

/** Identify a file by its leading bytes; the browser-supplied type and name are never trusted. */
export function sniffType(b: Uint8Array): "application/pdf" | "image/png" | "image/jpeg" | "image/webp" | null {
  if (b.length >= 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d) return "application/pdf";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "image/png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}

/**
 * Reject PDFs with active content. Licence copies are plain scans; scripts,
 * launch actions, embedded files and forms have no place in them.
 */
export function pdfHasActiveContent(b: Uint8Array): boolean {
  const text = Buffer.from(b).toString("latin1");
  return /\/(JavaScript|JS|Launch|EmbeddedFile|OpenAction|AA|RichMedia|XFA|SubmitForm|ImportData)\b/.test(text);
}

export type PreparedFile = { bytes: Buffer; contentType: string; ext: string; size: number };

/**
 * Validate and normalise an uploaded file.
 * Images are decoded and re-encoded (which strips EXIF/GPS metadata and any
 * trailing payload) and resized; PDFs are checked for active content.
 */
export async function prepareUpload(file: File, kind: UploadKind): Promise<PreparedFile> {
  if (!file || file.size === 0) throw new UploadError("empty");
  if (file.size > LIMITS[kind]) throw new UploadError("too_large");
  const input = new Uint8Array(await file.arrayBuffer());
  const type = sniffType(input);
  if (!type) throw new UploadError("type");

  if (type === "application/pdf") {
    if (kind !== "document") throw new UploadError("type");
    if (pdfHasActiveContent(input)) throw new UploadError("unsafe");
    return { bytes: Buffer.from(input), contentType: type, ext: "pdf", size: input.byteLength };
  }

  const image = sharp(input, { limitInputPixels: 40_000_000, failOn: "error" }).rotate();
  let out: Buffer;
  let contentType: string;
  let ext: string;
  try {
    if (kind === "logo") {
      out = await image.resize({ width: 512, height: 512, fit: "inside", withoutEnlargement: true }).png({ compressionLevel: 9 }).toBuffer();
      contentType = "image/png";
      ext = "png";
    } else if (kind === "hero") {
      // Wide banner image; re-encoded to WebP well under the 2 MB public-assets bucket limit.
      out = await image.resize({ width: 1920, height: 1280, fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
      contentType = "image/webp";
      ext = "webp";
    } else if (kind === "photo") {
      out = await image.resize({ width: 600, height: 750, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
      contentType = "image/jpeg";
      ext = "jpg";
    } else {
      out = await image.resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
      contentType = "image/jpeg";
      ext = "jpg";
    }
  } catch {
    throw new UploadError("type");
  }
  return { bytes: out, contentType, ext, size: out.byteLength };
}

/** Storage object name; always prefixed with the pharmacy id (enforced by storage RLS). */
export function objectPath(pharmacyId: string, folder: string, ext: string): string {
  return `${pharmacyId}/${folder}/${randomUUID()}.${ext}`;
}

export function fileFrom(fd: FormData, name: string): File | null {
  const v = fd.get(name);
  return v instanceof File && v.size > 0 ? v : null;
}
