import ExcelJS from "exceljs";
import { normalizeVariableName } from "@/lib/persuratan/template";

export const MAX_EXCEL_ROWS = 500;

export interface ParsedMergeSheet {
  sheetName: string;
  headers: string[];
  rows: Record<string, string>[];
}

const TANGGAL_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  timeZone: "UTC",
  day: "2-digit",
  month: "long",
  year: "numeric",
});

function cellToText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  // Excel menyimpan tanggal tanpa zona waktu; dibaca sebagai UTC agar tanggalnya tidak bergeser.
  if (value instanceof Date) return TANGGAL_FORMATTER.format(value);
  if (typeof value === "object") {
    if ("result" in value && value.result !== undefined && value.result !== null) {
      return cellToText(value.result as ExcelJS.CellValue);
    }
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join("").trim();
    }
    if ("text" in value && value.text !== undefined) {
      return String(value.text).trim();
    }
    return "";
  }
  return String(value).trim();
}

// Baris pertama = judul kolom (seperti sumber data mail merge Word); setiap judul menjadi variabel {{JUDUL_KOLOM}}.
export async function parseMergeWorkbook(buffer: Buffer): Promise<ParsedMergeSheet> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  } catch {
    throw new Error(
      "Berkas tidak dapat dibaca sebagai Excel (.xlsx). Pastikan format benar dan tidak berkata sandi."
    );
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new Error("Lembar kerja tidak ditemukan di dalam berkas Excel.");

  const headerRow = sheet.getRow(1);
  const columns: { index: number; name: string }[] = [];
  headerRow.eachCell((cell, colNumber) => {
    const name = normalizeVariableName(cellToText(cell.value));
    if (name && !columns.some((col) => col.name === name)) {
      columns.push({ index: colNumber, name });
    }
  });
  if (columns.length === 0) {
    throw new Error("Baris pertama Excel wajib berisi judul kolom (misalnya NAMA, NIM, KEPADA).");
  }

  const rows: Record<string, string>[] = [];
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    const record: Record<string, string> = {};
    let hasValue = false;
    for (const col of columns) {
      const text = cellToText(row.getCell(col.index).value);
      record[col.name] = text;
      if (text) hasValue = true;
    }
    if (!hasValue) continue;
    if (rows.length >= MAX_EXCEL_ROWS) {
      throw new Error(`Maksimal ${MAX_EXCEL_ROWS} baris per batch. Pecah berkas Excel menjadi beberapa bagian.`);
    }
    rows.push(record);
  }

  return { sheetName: sheet.name, headers: columns.map((col) => col.name), rows };
}
