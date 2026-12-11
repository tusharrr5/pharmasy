/**
 * CSV writing with spreadsheet formula-injection protection (CWE-1236):
 * any cell starting with = + - @ tab or CR is prefixed with an apostrophe so
 * that Excel/LibreOffice treat it as text. Pure numbers (e.g. "-5" is not
 * produced by this app; amounts are non-negative) are left intact.
 */
const DANGEROUS = /^[=+\-@\t\r]/;

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let s = String(value);
  if (DANGEROUS.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsvLine(cells: unknown[]): string {
  return cells.map(escapeCsvCell).join(",") + "\r\n";
}

/** UTF-8 BOM so that Excel opens Hindi text correctly. */
export const CSV_BOM = "﻿";
