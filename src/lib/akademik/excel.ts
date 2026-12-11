import ExcelJS from "exceljs";
import {
  DAY_LABELS,
  DAY_ORDER,
  normalizeCourseName,
  normalizeTime,
  parseDayName,
} from "@/lib/akademik/schedule";
import { PRODI_ENUM_LIST, PRODI_LABELS } from "@/lib/supabase/seed-data";
import type { ScheduleImportIssue, ScheduleImportRow } from "@/types/akademik";
import type { ProdiCode } from "@/types/sarpras";

export const JADWAL_SHEET_NAME = "Jadwal";
const GUIDE_SHEET_NAME = "Petunjuk";
export const MAX_JADWAL_ROWS = 3000;

export const JADWAL_TEMPLATE_HEADERS = [
  "Prodi",
  "Semester",
  "Kelas",
  "Hari",
  "Mulai",
  "Selesai",
  "Mata Kuliah",
  "SKS",
  "Dosen",
  "Ruang",
] as const;

type JadwalHeader = (typeof JADWAL_TEMPLATE_HEADERS)[number];

const COLUMN_WIDTHS: Record<JadwalHeader, number> = {
  Prodi: 9,
  Semester: 10,
  Kelas: 8,
  Hari: 10,
  Mulai: 9,
  Selesai: 9,
  "Mata Kuliah": 46,
  SKS: 6,
  Dosen: 42,
  Ruang: 14,
};

const GUIDE_LINES: string[] = [
  "Petunjuk Pengisian Impor Jadwal Kuliah FTK UIMSYA",
  "",
  "1. Isi lembar 'Jadwal', satu baris untuk satu sesi (atau satu slot 40 menit; slot berurutan digabung otomatis).",
  `2. Prodi: kode prodi (${PRODI_ENUM_LIST.join(", ")}).`,
  "3. Semester: angka 1–14. Semester ganjil untuk periode Ganjil, genap untuk periode Genap.",
  "4. Kelas: huruf rombel (A–D) atau kode SIAKAD seperti MPI-1A.",
  `5. Hari: ${DAY_ORDER.map((d) => DAY_LABELS[d]).join(", ")}.`,
  "6. Mulai & Selesai: format jam 24 (contoh 08:00 dan 08:40).",
  "7. Dosen: nama lengkap bergelar. Isi 'TEAM PRODI <KODE>' atau kosongkan untuk sesi yang diampu tim prodi.",
  "8. Ruang: kode ruang. Prefiks '1 -' = Kampus 1, '2 -' = Kampus 2; tanpa prefiks dicatat di Kampus 2.",
  "9. Dosen, mata kuliah, kelas, dan ruang yang belum ada di Data Master dibuat otomatis saat impor.",
  "10. Impor mengganti SELURUH jadwal periode yang dipilih. Periksa pratinjau sebelum menyimpan.",
  "",
  "Kode prodi:",
  ...PRODI_ENUM_LIST.map((code) => `   ${code} = ${PRODI_LABELS[code]}`),
];

export interface JadwalSheetRow {
  prodi: string;
  semester: number;
  kelas: string;
  hari: string;
  mulai: string;
  selesai: string;
  mataKuliah: string;
  sks: number;
  dosen: string;
  ruang: string;
}

/** Templat kosong (rows = []) atau berkas berisi data siap periksa. */
export async function buildJadwalWorkbookBuffer(rows: JadwalSheetRow[] = []): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "FTK UIMSYA Akademik";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(JADWAL_SHEET_NAME, {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.columns = JADWAL_TEMPLATE_HEADERS.map((header) => ({
    header,
    key: header,
    width: COLUMN_WIDTHS[header],
  }));
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A5F" } };

  for (const row of rows) {
    sheet.addRow([
      row.prodi,
      row.semester,
      row.kelas,
      row.hari,
      row.mulai,
      row.selesai,
      row.mataKuliah,
      row.sks,
      row.dosen,
      row.ruang,
    ]);
  }

  // Kolom jam dipaksa teks agar Excel tidak mengubahnya menjadi pecahan hari.
  sheet.getColumn(5).numFmt = "@";
  sheet.getColumn(6).numFmt = "@";

  const lastRow = Math.max(rows.length + 1, 500);
  const prodiList = `"${PRODI_ENUM_LIST.join(",")}"`;
  const dayList = `"${DAY_ORDER.map((d) => DAY_LABELS[d]).join(",")}"`;
  for (let r = 2; r <= lastRow; r += 1) {
    sheet.getCell(r, 1).dataValidation = { type: "list", allowBlank: false, formulae: [prodiList] };
    sheet.getCell(r, 4).dataValidation = { type: "list", allowBlank: false, formulae: [dayList] };
  }

  const guide = workbook.addWorksheet(GUIDE_SHEET_NAME);
  guide.getColumn(1).width = 110;
  GUIDE_LINES.forEach((line, index) => {
    const cell = guide.getCell(index + 1, 1);
    cell.value = line;
    if (index === 0) cell.font = { bold: true, size: 13 };
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  // Jam yang diketik di Excel tersimpan sebagai tanggal 1899-12-30 tanpa zona → dibaca sebagai UTC.
  if (value instanceof Date) {
    return `${String(value.getUTCHours()).padStart(2, "0")}:${String(value.getUTCMinutes()).padStart(2, "0")}`;
  }
  if (typeof value === "number") {
    if (value > 0 && value < 1) {
      const totalMinutes = Math.round(value * 24 * 60);
      return `${String(Math.floor(totalMinutes / 60)).padStart(2, "0")}:${String(totalMinutes % 60).padStart(2, "0")}`;
    }
    return String(value);
  }
  if (typeof value === "object") {
    if ("result" in value && value.result !== undefined && value.result !== null) {
      return cellText(value.result as ExcelJS.CellValue);
    }
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join("").trim();
    }
    if ("text" in value && value.text !== undefined) return String(value.text).trim();
    return "";
  }
  return String(value).replace(/\s+/g, " ").trim();
}

function normalizeHeader(text: string): string {
  return text.replace(/\*/g, "").replace(/\s+/g, " ").trim().toLowerCase();
}

function parseClassSection(raw: string, prodi: string): string | null {
  const upper = raw.toUpperCase().replace(/\s+/g, "");
  if (/^[A-D]$/.test(upper)) return upper;
  const match = upper.match(/^([A-Z]+)-?\d{1,2}([A-D])$/);
  if (match && match[1] === prodi) return match[2];
  return null;
}

export interface ParsedJadwalWorkbook {
  rows: ScheduleImportRow[];
  errors: ScheduleImportIssue[];
}

export async function parseJadwalWorkbook(buffer: Buffer): Promise<ParsedJadwalWorkbook> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  } catch {
    throw new Error("Berkas tidak dapat dibaca sebagai Excel (.xlsx). Pastikan format benar dan tidak berkata sandi.");
  }
  const sheet = workbook.getWorksheet(JADWAL_SHEET_NAME) ?? workbook.worksheets[0];
  if (!sheet) throw new Error("Lembar kerja 'Jadwal' tidak ditemukan.");

  const columnIndex = new Map<JadwalHeader, number>();
  sheet.getRow(1).eachCell((cell, colNumber) => {
    const key = normalizeHeader(cellText(cell.value));
    const header = JADWAL_TEMPLATE_HEADERS.find((h) => h.toLowerCase() === key);
    if (header && !columnIndex.has(header)) columnIndex.set(header, colNumber);
  });
  const missing = JADWAL_TEMPLATE_HEADERS.filter((h) => !columnIndex.has(h));
  if (missing.length > 0) {
    throw new Error(`Kolom wajib tidak ditemukan di baris pertama: ${missing.join(", ")}. Gunakan templat impor jadwal.`);
  }

  const rows: ScheduleImportRow[] = [];
  const errors: ScheduleImportIssue[] = [];

  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    const get = (header: JadwalHeader) => cellText(row.getCell(columnIndex.get(header) ?? 0).value);
    const values = JADWAL_TEMPLATE_HEADERS.map(get);
    if (values.every((v) => !v)) continue;
    if (rows.length + errors.length >= MAX_JADWAL_ROWS) {
      throw new Error(`Maksimal ${MAX_JADWAL_ROWS} baris per impor.`);
    }

    const problems: string[] = [];
    const prodi = get("Prodi").toUpperCase();
    if (!PRODI_ENUM_LIST.includes(prodi as ProdiCode)) problems.push(`Prodi "${get("Prodi")}" tidak dikenal`);
    const semester = Number(get("Semester"));
    if (!Number.isInteger(semester) || semester < 1 || semester > 14) problems.push("Semester harus angka 1–14");
    const section = parseClassSection(get("Kelas"), prodi);
    if (!section) problems.push(`Kelas "${get("Kelas")}" harus huruf A–D atau kode seperti ${prodi || "MPI"}-1A`);
    const day = parseDayName(get("Hari"));
    if (!day) problems.push(`Hari "${get("Hari")}" tidak dikenal`);
    const start = normalizeTime(get("Mulai"));
    const end = normalizeTime(get("Selesai"));
    if (!start || !end) problems.push("Jam Mulai/Selesai harus berformat HH:MM");
    else if (start >= end) problems.push("Jam Selesai harus setelah jam Mulai");
    const courseName = normalizeCourseName(get("Mata Kuliah"));
    if (!courseName) problems.push("Mata Kuliah wajib diisi");
    if (courseName.length > 180) problems.push("Nama Mata Kuliah maksimal 180 karakter");
    const sks = Number(get("SKS"));
    if (!Number.isInteger(sks) || sks < 1 || sks > 24) problems.push("SKS harus angka 1–24");
    const lecturer = get("Dosen");
    if (lecturer.length > 150) problems.push("Nama Dosen maksimal 150 karakter");
    const room = get("Ruang");
    if (room.length > 30) problems.push("Kode Ruang maksimal 30 karakter");

    if (problems.length > 0 || !section || !day || !start || !end) {
      errors.push({ rowNumber, message: problems.join("; ") });
      continue;
    }

    rows.push({
      rowNumber,
      prodi: prodi as ProdiCode,
      semester,
      classSection: section,
      dayOfWeek: day,
      startTime: start,
      endTime: end,
      courseName,
      sks,
      lecturerName: lecturer || null,
      roomCode: room || null,
    });
  }

  if (rows.length === 0 && errors.length === 0) {
    throw new Error("Lembar 'Jadwal' masih kosong.");
  }
  return { rows, errors };
}
