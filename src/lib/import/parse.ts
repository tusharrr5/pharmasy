import Papa from "papaparse";
import { HEADER_SYNONYMS, IMPORT_FIELDS, normaliseHeader } from "@/lib/inventory/fields";
import { IMPORT_LIMITS, ImportFileError } from "./limits";
import { isZip, readXlsxFirstSheet } from "./xlsx-reader";

export type ParsedSheet = {
  fileType: "csv" | "xlsx";
  headerRowIndex: number;
  headers: string[];
  /** Data rows (after the header row), each with its 1-based line number in the file. */
  rows: Array<{ line: number; cells: string[] }>;
};

function decodeText(data: Uint8Array): string {
  let text = new TextDecoder("utf-8").decode(data);
  if (text.includes("�")) {
    // Many older billing programs export Windows-1252 text.
    text = new TextDecoder("windows-1252").decode(data);
  }
  return text.replace(/^﻿/, "");
}

function parseCsv(data: Uint8Array): string[][] {
  const text = decodeText(data);
  if (text.includes("\u0000")) throw new ImportFileError("The file appears to be binary, not CSV.");
  const result = Papa.parse<string[]>(text, { skipEmptyLines: false, delimiter: "", preview: IMPORT_LIMITS.maxRows + 51 });
  if (result.errors.some((e) => e.type === "Quotes")) {
    throw new ImportFileError("The CSV file has unbalanced quotes and could not be read safely.");
  }
  return result.data.map((row) => row.slice(0, IMPORT_LIMITS.maxColumns).map((c) => String(c ?? "").slice(0, IMPORT_LIMITS.maxCellChars)));
}

const knownHeaders = new Set(IMPORT_FIELDS.flatMap((f) => HEADER_SYNONYMS[f].map(normaliseHeader)));

/** Billing exports often start with title lines; find the row that looks like the header. */
export function detectHeaderRow(matrix: string[][]): number {
  const limit = Math.min(matrix.length, 20);
  let best = -1;
  let bestScore = 0;
  for (let i = 0; i < limit; i++) {
    const row = matrix[i] ?? [];
    const score = row.filter((c) => knownHeaders.has(normaliseHeader(c))).length;
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  }
  if (bestScore >= 2) return best;
  return matrix.findIndex((row) => row.some((c) => c.trim() !== ""));
}

export function detectFileType(fileName: string, data: Uint8Array): "csv" | "xlsx" {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".xlsx")) {
    if (!isZip(data)) throw new ImportFileError("The file has an .xlsx name but is not an Excel workbook.");
    return "xlsx";
  }
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) {
    if (isZip(data)) throw new ImportFileError("The file has a .csv name but is a compressed archive.");
    return "csv";
  }
  if (lower.endsWith(".xls")) {
    throw new ImportFileError("Old .xls files are not supported. Please save the file as .xlsx or .csv and upload again.");
  }
  throw new ImportFileError("Only .csv and .xlsx files are accepted.");
}

export function parseSpreadsheet(fileName: string, data: Uint8Array): ParsedSheet {
  if (data.length === 0) throw new ImportFileError("The file is empty.");
  if (data.length > IMPORT_LIMITS.maxFileBytes) {
    throw new ImportFileError(`The file is larger than ${IMPORT_LIMITS.maxFileBytes / (1024 * 1024)} MB.`);
  }
  const fileType = detectFileType(fileName, data);
  const matrix = fileType === "xlsx" ? readXlsxFirstSheet(data) : parseCsv(data);
  const headerRowIndex = detectHeaderRow(matrix);
  if (headerRowIndex < 0) throw new ImportFileError("No data was found in the file.");
  const headerCells = matrix[headerRowIndex] ?? [];
  const headers = headerCells.map((h, i) => (h.trim() === "" ? `Column ${i + 1}` : h.trim().slice(0, 100)));
  const rows: ParsedSheet["rows"] = [];
  for (let i = headerRowIndex + 1; i < matrix.length; i++) {
    const cells = matrix[i] ?? [];
    if (!cells.some((c) => c.trim() !== "")) continue;
    rows.push({ line: i + 1, cells });
    if (rows.length > IMPORT_LIMITS.maxRows) {
      throw new ImportFileError(`The file has more than ${IMPORT_LIMITS.maxRows.toLocaleString("en-IN")} data rows. Split it into smaller files and use "partial update".`);
    }
  }
  if (rows.length === 0) throw new ImportFileError("The file has a header row but no data rows.");
  return { fileType, headerRowIndex, headers, rows };
}
