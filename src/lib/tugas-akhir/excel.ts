import ExcelJS from "exceljs";
import { cellText, normalizeHeader, styleHeader } from "@/lib/rekap-perangkat/excel";
import { isSubmittedMark, toProdiCode } from "@/lib/rekap-perangkat/perangkat";
import { PRODI_ENUM_LIST } from "@/lib/supabase/seed-data";
import { JENIS_TA_LABELS, JENIS_TA_LIST } from "@/lib/tugas-akhir/requirements";
import { InputError, parseMahasiswaInput, parseNomorInduk } from "@/lib/tugas-akhir/validate";
import type { TaImportIssue, TaImportSummary, TaMahasiswa, TaMahasiswaInput } from "@/types/tugas-akhir";

type ColumnKey = keyof TaMahasiswaInput;
type RawValues = Partial<Record<ColumnKey, string | boolean>>;

const COLUMNS: { key: ColumnKey; header: string; width: number }[] = [
  { key: "nim", header: "NIM", width: 18 },
  { key: "nis", header: "NIS", width: 18 },
  { key: "nama", header: "Nama", width: 34 },
  { key: "tahun_masuk", header: "Tahun Masuk", width: 13 },
  { key: "prodi", header: "Prodi", width: 10 },
  { key: "jenis_ta", header: "Jenis TA", width: 12 },
  { key: "judul", header: "Judul", width: 60 },
  { key: "ujian_seminar", header: "Ujian Seminar", width: 15 },
  { key: "revisi_seminar", header: "Revisi Seminar", width: 15 },
  { key: "ujian_ta", header: "Ujian TA", width: 12 },
  { key: "revisi_ta", header: "Revisi TA", width: 12 },
  { key: "validasi_ijazah", header: "Validasi Ijazah", width: 15 },
  { key: "komentar", header: "Komentar", width: 34 },
];

const FLAG_KEYS: ReadonlySet<ColumnKey> = new Set<ColumnKey>([
  "ujian_seminar",
  "revisi_seminar",
  "ujian_ta",
  "revisi_ta",
  "validasi_ijazah",
]);

const SHEET_NAME = "Tugas Akhir";
const HEADER_ROW = 1;
const DROPDOWN_ROWS = 500;

/* ---------- Ekspor & template ---------- */

function toCell(mahasiswa: TaMahasiswaInput, key: ColumnKey): string | number | null {
  if (key === "jenis_ta") return mahasiswa.jenis_ta ? JENIS_TA_LABELS[mahasiswa.jenis_ta] : null;
  const value = mahasiswa[key];
  if (typeof value === "boolean") return value ? "Sudah" : "Belum";
  return value;
}

function dropdownFor(key: ColumnKey): string | null {
  if (FLAG_KEYS.has(key)) return "Sudah,Belum";
  if (key === "prodi") return PRODI_ENUM_LIST.join(",");
  if (key === "jenis_ta") return JENIS_TA_LIST.map((jenis) => JENIS_TA_LABELS[jenis]).join(",");
  return null;
}

/** Daftar kosong menghasilkan template; daftar terisi menghasilkan ekspor yang bisa diimpor ulang. */
export async function buildTaWorkbook(list: TaMahasiswaInput[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "FTK UIMSYA";
  const sheet = workbook.addWorksheet(SHEET_NAME, { views: [{ state: "frozen", ySplit: HEADER_ROW }] });

  COLUMNS.forEach(({ key, width }, i) => {
    const column = sheet.getColumn(i + 1);
    column.width = width;
    // Format teks agar Excel tidak membuang nol di depan atau membulatkan NIM panjang.
    if (key === "nim" || key === "nis") column.numFmt = "@";
  });
  const header = sheet.getRow(HEADER_ROW);
  header.values = COLUMNS.map((c) => c.header);
  styleHeader(header);
  list.forEach((mahasiswa, i) => {
    sheet.getRow(HEADER_ROW + 1 + i).values = COLUMNS.map((c) => toCell(mahasiswa, c.key));
  });

  const lastRow = HEADER_ROW + Math.max(list.length, DROPDOWN_ROWS);
  COLUMNS.forEach(({ key }, i) => {
    const choices = dropdownFor(key);
    if (!choices) return;
    for (let r = HEADER_ROW + 1; r <= lastRow; r += 1) {
      sheet.getCell(r, i + 1).dataValidation = { type: "list", allowBlank: true, formulae: [`"${choices}"`] };
    }
  });
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

/* ---------- Impor ---------- */

export interface ParsedTaWorkbook {
  rows: { rowNumber: number; values: RawValues }[];
  issues: TaImportIssue[];
}

function parseCell(key: ColumnKey, header: string, text: string): string | boolean {
  if (FLAG_KEYS.has(key)) {
    const mark = isSubmittedMark(text);
    if (mark === null) throw new InputError(`Kolom ${header} berisi "${text}"; isi Sudah atau Belum.`);
    return mark;
  }
  if (key === "prodi") return toProdiCode(text);
  if (key === "jenis_ta") return text.toLowerCase();
  return text;
}

/** Sel kosong tidak masuk ke values, sehingga impor tidak menghapus data yang sudah ada. */
export async function parseTaWorkbook(buffer: Buffer): Promise<ParsedTaWorkbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  const sheet = workbook.getWorksheet(SHEET_NAME) ?? workbook.worksheets[0];
  if (!sheet) throw new Error("Berkas Excel tidak berisi sheet.");

  const positions = new Map<string, number>();
  sheet.getRow(HEADER_ROW).eachCell((cell, col) => {
    positions.set(normalizeHeader(cellText(cell.value)), col);
  });
  const columns = COLUMNS.flatMap((c) => {
    const position = positions.get(c.header.toLowerCase());
    return position ? [{ ...c, position }] : [];
  });
  if (!["nim", "nis", "nama"].every((key) => columns.some((c) => c.key === key))) {
    throw new Error('Baris pertama harus memuat kolom "NIM", "NIS", dan "Nama". Gunakan berkas dari Unduh Template.');
  }

  const out: ParsedTaWorkbook = { rows: [], issues: [] };
  for (let r = HEADER_ROW + 1; r <= sheet.rowCount; r += 1) {
    const row = sheet.getRow(r);
    const values: RawValues = {};
    try {
      for (const { key, header, position } of columns) {
        const text = cellText(row.getCell(position).value);
        if (text) values[key] = parseCell(key, header, text);
      }
      if (Object.keys(values).length > 0) out.rows.push({ rowNumber: r, values });
    } catch (error) {
      if (!(error instanceof InputError)) throw error;
      out.issues.push({ rowNumber: r, message: error.message });
    }
  }
  return out;
}

export interface TaImportPlan {
  summary: TaImportSummary;
  /** Baris baru & berubah, siap di-upsert per NIM. */
  upserts: TaMahasiswaInput[];
}

const isSame = (a: TaMahasiswaInput, b: TaMahasiswaInput) => COLUMNS.every(({ key }) => a[key] === b[key]);

export function planTaImport(parsed: ParsedTaWorkbook, existing: TaMahasiswa[]): TaImportPlan {
  const byNim = new Map(existing.map((m) => [m.nim, m]));
  const seen = new Set<string>();
  const upserts: TaMahasiswaInput[] = [];
  const summary: TaImportSummary = {
    totalRows: parsed.rows.length + parsed.issues.length,
    baru: 0,
    diubah: 0,
    sama: 0,
    issues: [...parsed.issues],
  };

  for (const { rowNumber, values } of parsed.rows) {
    try {
      const nim = parseNomorInduk(values.nim, "NIM");
      if (seen.has(nim)) throw new InputError(`NIM ${nim} muncul lebih dari sekali di berkas.`);
      seen.add(nim);
      const current = byNim.get(nim);
      const input = parseMahasiswaInput({ ...current, ...values });
      if (current && isSame(current, input)) {
        summary.sama += 1;
        continue;
      }
      summary[current ? "diubah" : "baru"] += 1;
      upserts.push(input);
    } catch (error) {
      if (!(error instanceof InputError)) throw error;
      summary.issues.push({ rowNumber, message: error.message });
    }
  }
  summary.issues.sort((a, b) => a.rowNumber - b.rowNumber);
  return { summary, upserts };
}
