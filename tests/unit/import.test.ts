import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { suggestColumnMapping } from "@/lib/inventory/fields";
import { escapeCsvCell, toCsvLine } from "@/lib/import/csv-writer";
import { ImportFileError } from "@/lib/import/limits";
import { normaliseRow, parseAvailability, parseExpiry, parseQuantity, rowIdentity, validateRows } from "@/lib/import/normalize";
import { detectHeaderRow, parseSpreadsheet } from "@/lib/import/parse";
import { buildImportTemplateXlsx, TEMPLATE_HEADERS } from "@/lib/import/template";
import { buildXlsx } from "@/lib/import/xlsx-writer";
import { excelSerialToISO, isDateFormatCode, readXlsxFirstSheet } from "@/lib/import/xlsx-reader";

const enc = (s: string) => new TextEncoder().encode(s);

describe("expiry parsing", () => {
  it.each([
    ["2027-08-15", "2027-08-15"],
    ["15/08/2027", "2027-08-15"],
    ["15-08-27", "2027-08-15"],
    ["08/2027", "2027-08-31"],
    ["02/28", "2028-02-29"],
    ["Aug-2027", "2027-08-31"],
    ["SEPT 27", "2027-09-30"],
    ["5 Mar 2027", "2027-03-05"],
    ["46630", "2027-08-31"],
    ["", null],
  ])("%s -> %s", (input, expected) => {
    expect(parseExpiry(input)).toEqual({ ok: true, value: expected });
  });
  it.each(["31/02/2027", "13/2027", "tomorrow", "2027-13-01"])("rejects %s", (input) => {
    expect(parseExpiry(input).ok).toBe(false);
  });
});

describe("quantity parsing", () => {
  it("keeps blank as unknown (not zero)", () => {
    expect(parseQuantity("")).toEqual({ ok: true, value: null });
  });
  it("parses numbers", () => {
    expect(parseQuantity("1,200")).toEqual({ ok: true, value: "1200" });
    expect(parseQuantity("2.50")).toEqual({ ok: true, value: "2.5" });
    expect(parseQuantity("0")).toEqual({ ok: true, value: "0" });
    expect(parseQuantity("12.000000000001")).toEqual({ ok: true, value: "12" });
  });
  it("rejects invalid quantities", () => {
    expect(parseQuantity("-3").ok).toBe(false);
    expect(parseQuantity("ten").ok).toBe(false);
    expect(parseQuantity("1.2345").ok).toBe(false);
  });
});

describe("availability parsing", () => {
  it("maps common words", () => {
    expect(parseAvailability("Available")).toEqual({ ok: true, value: "in_stock" });
    expect(parseAvailability("Out of stock")).toEqual({ ok: true, value: "out_of_stock" });
    expect(parseAvailability("")).toEqual({ ok: true, value: "auto" });
    expect(parseAvailability("maybe").ok).toBe(false);
  });
});

describe("column mapping", () => {
  it("maps typical billing software headers", () => {
    const m = suggestColumnMapping(["Sr", "Item Name", "Mfg", "Batch No.", "Exp.", "Cl. Stock", "M.R.P.", "P.Rate", "Pack"]);
    expect(m).toMatchObject({ name: 1, manufacturer: 2, batch_number: 3, expiry_date: 4, quantity: 5, mrp: 6, purchase_price: 7, pack_size: 8 });
  });
  it("maps the template headers completely", () => {
    const m = suggestColumnMapping(TEMPLATE_HEADERS);
    expect(Object.keys(m)).toHaveLength(18);
  });
});

describe("row normalisation", () => {
  const mapping = { name: 0, strength: 1, batch_number: 2, quantity: 3, mrp: 4, selling_price: 5, purchase_price: 6, price_unit: 7 };
  it("normalises a good row", () => {
    const r = normaliseRow(["  Paracetamol   500 ", "500 mg", "B 12", "10", "30", "28.5", "20", "per strip"], mapping, { pharmacyType: "retail" });
    expect(r.errors).toEqual([]);
    expect(r.data).toMatchObject({ name: "Paracetamol 500", mrp_paise: 3000, selling_price_paise: 2850, purchase_price_paise: 2000, quantity: "10" });
  });
  it("rejects formula injection in text cells", () => {
    const r = normaliseRow(['=HYPERLINK("http://evil")', "", "", "", "", "", "", ""], mapping, { pharmacyType: "retail" });
    expect(r.data).toBeNull();
    expect(r.errors.join()).toMatch(/formula/);
  });
  it("requires a price unit for hospital purchase prices", () => {
    const r = normaliseRow(["Drug", "", "", "1", "10", "9", "5", ""], mapping, { pharmacyType: "hospital" });
    expect(r.data).toBeNull();
    expect(r.errors.join()).toMatch(/Price unit is required/);
    const ok = normaliseRow(["Drug", "", "", "1", "10", "9", "5", ""], mapping, { pharmacyType: "hospital", defaultPriceUnit: "per vial" });
    expect(ok.data?.price_unit).toBe("per vial");
  });
  it("never invents missing prices", () => {
    const r = normaliseRow(["Drug", "", "", "1", "10", "", "", "per pack"], mapping, { pharmacyType: "hospital" });
    expect(r.data?.purchase_price_paise).toBeNull();
    expect(r.data?.selling_price_paise).toBeNull();
  });
  it("detects duplicates using the database identity rules", () => {
    const rows = [
      { line: 2, cells: ["Paracetamol", "500 mg", "b12", "10", "", "", "", ""] },
      { line: 3, cells: ["paracetamol ", "500  MG", "B 12", "5", "", "", "", ""] },
      { line: 4, cells: ["Paracetamol", "650 mg", "B12", "5", "", "", "", ""] },
      { line: 5, cells: ["", "", "", "", "", "", "", ""] },
    ];
    const v = validateRows(rows, mapping, { pharmacyType: "retail" });
    expect(v.map((r) => r.status)).toEqual(["valid", "duplicate", "valid", "invalid"]);
    expect(v[1]?.messages[0]).toMatch(/row 2/);
    expect(rowIdentity({ name: "A  b", strength: null, manufacturer: null, pack_size: null, batch_number: " x 1 " })).toBe("a b||||X1");
  });
});

describe("CSV parsing", () => {
  it("skips title rows and finds the header", () => {
    const csv = "My Pharmacy Stock Report,,\nAs on 01-11-2026,,\nItem Name,Batch,Qty\nDolo 650,A1,10\n,,\nCrocin,B2,5\n";
    const sheet = parseSpreadsheet("stock.csv", enc(csv));
    expect(sheet.headerRowIndex).toBe(2);
    expect(sheet.headers).toEqual(["Item Name", "Batch", "Qty"]);
    expect(sheet.rows).toEqual([
      { line: 4, cells: ["Dolo 650", "A1", "10"] },
      { line: 6, cells: ["Crocin", "B2", "5"] },
    ]);
  });
  it("handles quoted fields, semicolons and BOM", () => {
    const sheet = parseSpreadsheet("s.csv", enc('﻿Item Name;Qty;MRP\n"Syrup; 100 ml";3;"1,250.00"\n'));
    expect(sheet.rows[0]?.cells).toEqual(["Syrup; 100 ml", "3", "1,250.00"]);
  });
  it("decodes Windows-1252 exports", () => {
    const bytes = new Uint8Array([...enc("Item Name,Qty\nCaf"), 0xe9, ...enc(",1\n")]);
    expect(parseSpreadsheet("s.csv", bytes).rows[0]?.cells[0]).toBe("Café");
  });
  it("rejects wrong types, empty and oversize files", () => {
    expect(() => parseSpreadsheet("s.exe", enc("x"))).toThrow(ImportFileError);
    expect(() => parseSpreadsheet("s.xls", enc("x"))).toThrow(/\.xlsx or \.csv/);
    expect(() => parseSpreadsheet("s.csv", new Uint8Array())).toThrow(/empty/);
    expect(() => parseSpreadsheet("s.csv", new Uint8Array(6 * 1024 * 1024))).toThrow(/larger/);
    expect(() => parseSpreadsheet("s.csv", zipSync({ a: strToU8("x") }))).toThrow(/archive/);
    expect(() => parseSpreadsheet("s.xlsx", enc("Item Name,Qty\n"))).toThrow(/not an Excel/);
  });
  it("rejects more rows than the limit", () => {
    const csv = "Item Name,Qty\n" + Array.from({ length: 20_001 }, (_, i) => `M${i},1`).join("\n");
    expect(() => parseSpreadsheet("s.csv", enc(csv))).toThrow(/more than/);
  });
  it("detectHeaderRow falls back to the first non-empty row", () => {
    expect(detectHeaderRow([[""], ["a", "b"], ["c", "d"]])).toBe(1);
  });
});

describe("XLSX", () => {
  it("round-trips the generated template", () => {
    const rows = readXlsxFirstSheet(buildImportTemplateXlsx());
    expect(rows[0]).toEqual(TEMPLATE_HEADERS);
    expect(rows[1]?.[0]).toBe("Paracetamol 500 (EXAMPLE)");
  });
  it("reads shared strings, numbers, dates, booleans, and ignores formulas", () => {
    const files = {
      "[Content_Types].xml": strToU8("<Types/>"),
      "xl/workbook.xml": strToU8('<workbook><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>'),
      "xl/_rels/workbook.xml.rels": strToU8('<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'),
      "xl/sharedStrings.xml": strToU8("<sst><si><t>Item Name</t></si><si><r><t>Dolo </t></r><r><t>650 &amp; co</t></r></si><si><t>Exp</t></si></sst>"),
      "xl/styles.xml": strToU8('<styleSheet><numFmts><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="2"/></cellXfs></styleSheet>'),
      "xl/worksheets/sheet1.xml": strToU8(
        '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>2</v></c></row>' +
          '<row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2" s="2"><v>12.5</v></c><c r="C2" s="1"><v>46630</v></c><c r="D2" t="b"><v>1</v></c><c r="E2"><f>SUM(1,2)</f><v>3</v></c><c r="F2" t="inlineStr"><is><t>inline</t></is></c></row></sheetData></worksheet>',
      ),
    };
    const rows = readXlsxFirstSheet(zipSync(files));
    expect(rows[0]).toEqual(["Item Name", "", "Exp"]);
    expect(rows[1]).toEqual(["Dolo 650 & co", "12.5", "2027-08-31", "TRUE", "3", "inline"]);
  });
  it("rejects DTD / entity expansion attacks", () => {
    const evil = buildXlsx([{ name: "S", rows: [["a"]] }]);
    const files = {
      "xl/workbook.xml": strToU8('<!DOCTYPE x [<!ENTITY a "aaaa">]><workbook><sheets><sheet r:id="rId1"/></sheets></workbook>'),
      "xl/worksheets/sheet1.xml": strToU8("<worksheet/>"),
    };
    expect(evil.length).toBeGreaterThan(0);
    expect(() => readXlsxFirstSheet(zipSync(files))).toThrow(/document type definition/);
  });
  it("rejects zip bombs", () => {
    const huge = new Uint8Array(120 * 1024 * 1024); // 120 MB of zeros compresses to ~120 KB
    const bomb = zipSync({ "xl/workbook.xml": strToU8("<workbook/>"), "xl/worksheets/sheet1.xml": huge }, { level: 9 });
    expect(bomb.length).toBeLessThan(1024 * 1024);
    expect(() => readXlsxFirstSheet(bomb)).toThrow(ImportFileError);
  });
  it("is not fooled by falsified uncompressed sizes in the zip headers", () => {
    const z = zipSync({ "xl/workbook.xml": strToU8("<workbook/>"), "xl/worksheets/sheet1.xml": new Uint8Array(50 * 1024 * 1024) }, { level: 9 });
    const dv = new DataView(z.buffer);
    // Patch every local header and central directory entry to claim 100 bytes.
    for (let i = 0; i < z.length - 4; i++) {
      const sig = dv.getUint32(i, true);
      if (sig === 0x04034b50) dv.setUint32(i + 22, 100, true);
      if (sig === 0x02014b50) dv.setUint32(i + 24, 100, true);
    }
    const before = process.memoryUsage().arrayBuffers;
    let rows: string[][] = [];
    try {
      rows = readXlsxFirstSheet(z);
    } catch (e) {
      expect(e).toBeInstanceOf(ImportFileError);
    }
    expect(rows.length).toBe(0);
    expect(process.memoryUsage().arrayBuffers - before).toBeLessThan(20 * 1024 * 1024);
  });
  it("rejects malformed archives", () => {
    const bad = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(() => readXlsxFirstSheet(bad)).toThrow(ImportFileError);
  });
  it("detects date number formats", () => {
    expect(isDateFormatCode("dd/mm/yyyy")).toBe(true);
    expect(isDateFormatCode("mmm-yy")).toBe(true);
    expect(isDateFormatCode("#,##0.00")).toBe(false);
    expect(isDateFormatCode('"Rs" 0.00')).toBe(false);
    expect(excelSerialToISO(1)).toBe("1899-12-31");
    expect(excelSerialToISO(45658)).toBe("2025-01-01");
  });
});

describe("CSV writing", () => {
  it("neutralises formula injection", () => {
    expect(escapeCsvCell("=1+1")).toBe("'=1+1");
    expect(escapeCsvCell("+91 999")).toBe("'+91 999");
    expect(escapeCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(escapeCsvCell("-12.5")).toBe("-12.5");
    expect(escapeCsvCell('a "quoted", value')).toBe('"a ""quoted"", value"');
    expect(toCsvLine(["a", null, 3])).toBe("a,,3\r\n");
  });
});
