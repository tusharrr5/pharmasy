/**
 * Minimal, defensive XLSX reader.
 *
 * - Reads only the parts needed (workbook, rels, shared strings, styles, the
 *   first worksheet). Macros, external links, embedded objects are ignored.
 * - Never evaluates formulas: only cached cell values (<v>) are read.
 * - Rejects DTDs/entities (XXE / billion-laughs) and never expands entities
 *   other than the five predefined XML entities and numeric references.
 * - Guards against zip bombs using declared sizes, entry counts, compression
 *   ratio, and by verifying actual inflated sizes.
 */
import { unzipSync } from "fflate";
import { IMPORT_LIMITS, ImportFileError } from "./limits";

const WANTED = /^(xl\/workbook\.xml|xl\/_rels\/workbook\.xml\.rels|xl\/sharedStrings\.xml|xl\/styles\.xml|xl\/worksheets\/sheet\d+\.xml)$/;

export function isZip(data: Uint8Array): boolean {
  return data.length > 4 && data[0] === 0x50 && data[1] === 0x4b && data[2] === 0x03 && data[3] === 0x04;
}

function unzipParts(data: Uint8Array): Record<string, Uint8Array> {
  if (!isZip(data)) throw new ImportFileError("The file is not a valid .xlsx workbook.");
  let entries = 0;
  let declaredTotal = 0;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(data, {
      filter(file) {
        entries += 1;
        if (entries > IMPORT_LIMITS.maxZipEntries) throw new ImportFileError("The workbook contains too many parts.");
        if (file.name.includes("..") || file.name.startsWith("/")) throw new ImportFileError("The workbook contains an invalid path.");
        if (!WANTED.test(file.name)) return false;
        if (file.compression !== 0 && file.compression !== 8) throw new ImportFileError("Unsupported compression in workbook.");
        declaredTotal += file.originalSize;
        if (declaredTotal > IMPORT_LIMITS.maxUncompressedBytes) throw new ImportFileError("The workbook is too large when uncompressed.");
        if (file.originalSize > 1_000_000 && file.size > 0 && file.originalSize / file.size > IMPORT_LIMITS.maxCompressionRatio) {
          throw new ImportFileError("The workbook looks like a compression bomb and was rejected.");
        }
        return true;
      },
    });
  } catch (error) {
    if (error instanceof ImportFileError) throw error;
    throw new ImportFileError("The workbook could not be opened. It may be damaged or password protected.");
  }
  let actualTotal = 0;
  for (const part of Object.values(files)) actualTotal += part.length;
  if (actualTotal > IMPORT_LIMITS.maxUncompressedBytes) throw new ImportFileError("The workbook is too large when uncompressed.");
  return files;
}

const decoder = new TextDecoder("utf-8");

function xmlText(part: Uint8Array | undefined): string {
  if (!part) return "";
  const xml = decoder.decode(part);
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new ImportFileError("The workbook contains a document type definition, which is not allowed.");
  return xml;
}

export function decodeXmlEntities(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|lt|gt|amp|quot|apos);/g, (_m, ent: string) => {
    switch (ent) {
      case "lt": return "<";
      case "gt": return ">";
      case "amp": return "&";
      case "quot": return '"';
      case "apos": return "'";
      default: {
        const code = ent.startsWith("#x") ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10);
        if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return "";
        if (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) return "";
        return String.fromCodePoint(code);
      }
    }
  });
}

function attr(attrs: string, name: string): string | undefined {
  const m = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attrs);
  return m ? decodeXmlEntities(m[1] ?? "") : undefined;
}

function richText(fragment: string): string {
  const withoutPhonetic = fragment.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
  let out = "";
  const re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(withoutPhonetic))) out += decodeXmlEntities(m[1] ?? "");
  return out;
}

function parseSharedStrings(xml: string): string[] {
  const out: string[] = [];
  const re = /<si\b[^>]*>([\s\S]*?)<\/si>|<si\b[^>]*\/>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) out.push(m[1] ? richText(m[1]) : "");
  return out;
}

const BUILTIN_DATE_FORMATS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58]);

export function isDateFormatCode(code: string): boolean {
  const stripped = code.replace(/"[^"]*"/g, "").replace(/\[[^\]]*\]/g, "").replace(/\\./g, "");
  return /[dy]/i.test(stripped) || (/m/i.test(stripped) && !/[0#?]/.test(stripped));
}

function parseDateStyles(xml: string): boolean[] {
  if (!xml) return [];
  const customDate = new Map<number, boolean>();
  const fmtRe = /<numFmt\b([^>]*)\/?>/g;
  let m: RegExpExecArray | null;
  while ((m = fmtRe.exec(xml))) {
    const id = Number(attr(m[1] ?? "", "numFmtId"));
    const code = attr(m[1] ?? "", "formatCode") ?? "";
    if (Number.isFinite(id)) customDate.set(id, isDateFormatCode(code));
  }
  const xfsBlock = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(xml)?.[1] ?? "";
  const styles: boolean[] = [];
  const xfRe = /<xf\b([^>]*?)(?:\/>|>[\s\S]*?<\/xf>)/g;
  while ((m = xfRe.exec(xfsBlock))) {
    const id = Number(attr(m[1] ?? "", "numFmtId") ?? "0");
    styles.push(customDate.get(id) ?? BUILTIN_DATE_FORMATS.has(id));
  }
  return styles;
}

/** Convert an Excel serial date to YYYY-MM-DD. */
export function excelSerialToISO(serial: number, date1904 = false): string | null {
  if (!Number.isFinite(serial) || serial <= 0 || serial > 2958465) return null;
  const whole = Math.floor(serial);
  const base = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  const d = new Date(base + whole * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export function columnIndex(ref: string): number {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? "";
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function firstSheetPath(workbookXml: string, relsXml: string): string {
  const sheet = /<sheet\b([^>]*)\/?>/.exec(workbookXml);
  const rid = sheet ? attr(sheet[1] ?? "", "r:id") : undefined;
  if (rid) {
    const relRe = /<Relationship\b([^>]*)\/?>/g;
    let m: RegExpExecArray | null;
    while ((m = relRe.exec(relsXml))) {
      if (attr(m[1] ?? "", "Id") === rid) {
        const target = attr(m[1] ?? "", "Target") ?? "";
        const resolved = target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
        if (/^xl\/worksheets\/sheet\d+\.xml$/.test(resolved)) return resolved;
      }
    }
  }
  return "xl/worksheets/sheet1.xml";
}

/** Read the first worksheet of an .xlsx file as a matrix of strings. */
export function readXlsxFirstSheet(data: Uint8Array): string[][] {
  const parts = unzipParts(data);
  const workbookXml = xmlText(parts["xl/workbook.xml"]);
  if (!workbookXml) throw new ImportFileError("The workbook has no worksheet.");
  const date1904 = /<workbookPr\b[^>]*date1904="(1|true)"/.test(workbookXml);
  const sheetPath = firstSheetPath(workbookXml, xmlText(parts["xl/_rels/workbook.xml.rels"]));
  const sheetXml = xmlText(parts[sheetPath]);
  if (!sheetXml) throw new ImportFileError("The first worksheet could not be found.");
  const shared = parseSharedStrings(xmlText(parts["xl/sharedStrings.xml"]));
  const dateStyles = parseDateStyles(xmlText(parts["xl/styles.xml"]));

  const rows: string[][] = [];
  const rowRe = /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g;
  const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
  let rowMatch: RegExpExecArray | null;
  let nextRow = 0;
  while ((rowMatch = rowRe.exec(sheetXml))) {
    const rAttr = attr(rowMatch[1] ?? "", "r");
    const rowIndex = rAttr ? Number(rAttr) - 1 : nextRow;
    nextRow = rowIndex + 1;
    if (!Number.isInteger(rowIndex) || rowIndex < 0) continue;
    if (rowIndex > IMPORT_LIMITS.maxRows + 50) throw new ImportFileError(`The file has more than ${IMPORT_LIMITS.maxRows} rows.`);
    const cells: string[] = [];
    let nextCol = 0;
    let cellMatch: RegExpExecArray | null;
    const body = rowMatch[2] ?? "";
    cellRe.lastIndex = 0;
    while ((cellMatch = cellRe.exec(body))) {
      const attrs = cellMatch[1] ?? "";
      const inner = cellMatch[2] ?? "";
      const ref = attr(attrs, "r");
      const col = ref ? columnIndex(ref) : nextCol;
      nextCol = col + 1;
      if (col < 0) continue;
      if (col >= IMPORT_LIMITS.maxColumns) continue;
      const type = attr(attrs, "t") ?? "n";
      const style = Number(attr(attrs, "s") ?? "0");
      const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
      let value = "";
      if (type === "s") value = shared[Number(v)] ?? "";
      else if (type === "inlineStr") value = richText(inner);
      else if (type === "str") value = decodeXmlEntities(v ?? "");
      else if (type === "b") value = v === "1" ? "TRUE" : v === "0" ? "FALSE" : "";
      else if (type === "e") value = "";
      else if (type === "d") value = decodeXmlEntities(v ?? "").slice(0, 10);
      else if (v !== undefined) {
        const raw = decodeXmlEntities(v);
        if (dateStyles[style]) value = excelSerialToISO(Number(raw), date1904) ?? raw;
        else value = raw;
      }
      if (value.length > IMPORT_LIMITS.maxCellChars) value = value.slice(0, IMPORT_LIMITS.maxCellChars);
      cells[col] = value;
    }
    for (let i = 0; i < cells.length; i++) if (cells[i] === undefined) cells[i] = "";
    rows[rowIndex] = cells;
  }
  for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
  return rows as string[][];
}
