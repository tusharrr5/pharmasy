export const IMPORT_LIMITS = {
  /** Maximum uploaded file size. */
  maxFileBytes: 5 * 1024 * 1024,
  /** Maximum number of data rows per file. */
  maxRows: 20_000,
  /** Maximum number of columns per row. */
  maxColumns: 60,
  /** Maximum characters per cell. */
  maxCellChars: 1_000,
  /** XLSX: maximum number of entries in the zip archive. */
  maxZipEntries: 2_000,
  /** XLSX: maximum total uncompressed size of the parts we read. */
  maxUncompressedBytes: 80 * 1024 * 1024,
  /** XLSX: maximum compression ratio for any single large part (zip-bomb guard). */
  maxCompressionRatio: 250,
} as const;

export class ImportFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportFileError";
  }
}
