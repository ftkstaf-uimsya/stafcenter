import ExcelJS from "exceljs";
import {
  DOC_LABELS,
  PERANGKAT_DOC_TYPES,
  TEAM_LECTURER_LABEL,
  courseMatchKey,
  isSubmittedMark,
  isTeamName,
  lecturerMatchKey,
  missingDocs,
  toProdiCode,
  percent,
  countSubmitted,
} from "@/lib/rekap-perangkat/perangkat";
import type {
  PerangkatDocType,
  PerangkatImportIssue,
  PerangkatImportSummary,
  PerangkatRow,
} from "@/types/rekap-perangkat";

const HEADER_SCAN_ROWS = 15;
const PREFERRED_SHEET = "FTK";

/** Judul kolom Excel (huruf kecil) → jenis dokumen, mengikuti berkas rekap yang sudah dipakai. */
const DOC_HEADERS: Record<string, PerangkatDocType> = {
  rps: "rps",
  rtm: "rtm",
  "kontrak kuliah": "kontrak",
  "soal uts": "uts",
  "soal uas": "uas",
};

export interface ParsedPerangkatRow {
  rowNumber: number;
  prodi: string;
  lecturerName: string;
  courseName: string;
  marks: PerangkatDocType[];
}

export interface ParsedPerangkatWorkbook {
  sheetName: string;
  rows: ParsedPerangkatRow[];
  warnings: PerangkatImportIssue[];
}

export function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string" || typeof value === "number") return String(value).replace(/\s+/g, " ").trim();
  if (typeof value === "object") {
    if ("result" in value) return cellText((value.result ?? null) as ExcelJS.CellValue);
    if ("richText" in value && Array.isArray(value.richText)) return cellText(value.richText.map((p) => p.text).join(""));
    if ("text" in value && value.text !== undefined) return cellText(String(value.text));
  }
  return "";
}

export const normalizeHeader = (text: string) => text.replace(/[*:]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

interface HeaderMatch {
  rowNumber: number;
  columns: Map<string, number>;
}

function findHeader(sheet: ExcelJS.Worksheet): HeaderMatch | null {
  for (let r = 1; r <= Math.min(HEADER_SCAN_ROWS, sheet.rowCount); r += 1) {
    const columns = new Map<string, number>();
    sheet.getRow(r).eachCell((cell, col) => {
      const key = normalizeHeader(cellText(cell.value));
      if (key && !columns.has(key)) columns.set(key, col);
    });
    if (["prodi", "nama dosen", "nama mata kuliah", "rps"].every((h) => columns.has(h))) {
      return { rowNumber: r, columns };
    }
  }
  return null;
}

/** Baca sheet rekap fakultas (FTK), atau sheet pertama yang punya kolom Prodi, Nama Dosen, Nama Mata Kuliah, RPS. */
export async function parsePerangkatWorkbook(buffer: Buffer): Promise<ParsedPerangkatWorkbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  const ordered = [...workbook.worksheets].sort(
    (a, b) => Number(b.name.trim().toUpperCase() === PREFERRED_SHEET) - Number(a.name.trim().toUpperCase() === PREFERRED_SHEET)
  );

  for (const sheet of ordered) {
    const header = findHeader(sheet);
    if (!header) continue;
    const col = (name: string) => header.columns.get(name) ?? 0;
    const docColumns = Object.entries(DOC_HEADERS)
      .filter(([name]) => header.columns.has(name))
      .map(([name, doc]) => ({ doc, column: col(name) }));

    const out: ParsedPerangkatWorkbook = { sheetName: sheet.name, rows: [], warnings: [] };
    for (let r = header.rowNumber + 1; r <= sheet.rowCount; r += 1) {
      const row = sheet.getRow(r);
      const lecturerName = cellText(row.getCell(col("nama dosen")).value);
      const courseName = cellText(row.getCell(col("nama mata kuliah")).value);
      if (!lecturerName && !courseName) continue;
      if (!lecturerName || !courseName) {
        out.warnings.push({ rowNumber: r, message: "Nama dosen atau mata kuliah kosong; baris dilewati." });
        continue;
      }
      const marks: PerangkatDocType[] = [];
      for (const { doc, column } of docColumns) {
        const raw = cellText(row.getCell(column).value);
        const submitted = isSubmittedMark(raw);
        if (submitted === null) {
          out.warnings.push({ rowNumber: r, message: `Isi kolom ${DOC_LABELS[doc]} "${raw}" tidak dikenali; dianggap belum.` });
        } else if (submitted) {
          marks.push(doc);
        }
      }
      out.rows.push({
        rowNumber: r,
        prodi: toProdiCode(cellText(row.getCell(col("prodi")).value)),
        lecturerName,
        courseName,
        marks,
      });
    }
    return out;
  }
  throw new Error('Berkas tidak berisi sheet rekap dengan kolom "Prodi", "Nama Dosen", "Nama Mata Kuliah", dan "RPS".');
}

export interface PerangkatImportPlan {
  summary: PerangkatImportSummary;
  marks: { pengampu_id: string; doc_type: PerangkatDocType }[];
}

/** Cocokkan centang Excel ke baris rekap lewat prodi + nama mata kuliah + nama dosen (tanpa gelar). */
export function planPerangkatImport(
  parsed: ParsedPerangkatWorkbook,
  rows: PerangkatRow[],
  period: string
): PerangkatImportPlan {
  const index = new Map<string, PerangkatRow[]>();
  for (const row of rows) {
    const key = `${row.prodi}|${courseMatchKey(row.course_name)}`;
    index.set(key, [...(index.get(key) ?? []), row]);
  }

  const marks = new Map<string, { pengampu_id: string; doc_type: PerangkatDocType }>();
  const unmatched: PerangkatImportIssue[] = [];
  const warnings: PerangkatImportIssue[] = [...parsed.warnings];
  let matchedRows = 0;
  let existingMarks = 0;

  for (const item of parsed.rows) {
    if (item.marks.length === 0) continue;
    const candidates = index.get(`${item.prodi}|${courseMatchKey(item.courseName)}`) ?? [];
    const lecturerKey = lecturerMatchKey(item.lecturerName);
    const exact = isTeamName(item.lecturerName)
      ? candidates.find((c) => c.lecturer_id === null)
      : candidates.find((c) => c.lecturer_name !== null && lecturerMatchKey(c.lecturer_name) === lecturerKey);
    // Mata kuliah dengan satu pengampu saja: beda ejaan nama dosen (Nasrullah/Nasrulloh) dianggap orang yang sama.
    const match = exact ?? (candidates.length === 1 ? candidates[0] : undefined);
    if (match && !exact) {
      warnings.push({
        rowNumber: item.rowNumber,
        message: `Nama dosen "${item.lecturerName}" berbeda dengan rekap ("${match.lecturer_name ?? "Tim Prodi"}"); dicocokkan karena mata kuliah ini hanya punya satu pengampu.`,
      });
    }
    if (!match) {
      unmatched.push({
        rowNumber: item.rowNumber,
        message: `${item.prodi} · ${item.courseName} · ${item.lecturerName} tidak ditemukan di rekap periode ini.`,
      });
      continue;
    }
    matchedRows += 1;
    for (const doc of item.marks) {
      if (match.documents[doc]) existingMarks += 1;
      else marks.set(`${match.id}|${doc}`, { pengampu_id: match.id, doc_type: doc });
    }
  }

  return {
    summary: {
      period,
      sheetName: parsed.sheetName,
      totalRows: parsed.rows.length,
      matchedRows,
      newMarks: marks.size,
      existingMarks,
      unmatched,
      warnings,
    },
    marks: [...marks.values()],
  };
}

/* ---------- Ekspor (kolom sama dengan berkas rekap lama, bisa diimpor ulang) ---------- */

const HEADER_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A5F" } };
const MARK = "√";
const DOC_HEADER_LABELS = PERANGKAT_DOC_TYPES.map((doc) =>
  doc === "kontrak" ? "KONTRAK KULIAH" : DOC_LABELS[doc].toUpperCase()
);

export function styleHeader(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });
}

const lecturerLabel = (row: PerangkatRow) => row.lecturer_name ?? `${TEAM_LECTURER_LABEL} ${row.prodi}`;
const docMarks = (row: PerangkatRow) => PERANGKAT_DOC_TYPES.map((doc) => (row.documents[doc] ? MARK : null));

export async function buildPerangkatWorkbook(
  allRows: PerangkatRow[],
  periodLabel: string,
  exportedAt: string
): Promise<Buffer> {
  const rows = allRows.filter((r) => r.is_required);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "FTK UIMSYA";

  const ftk = workbook.addWorksheet(PREFERRED_SHEET);
  ftk.getCell("A1").value = `REKAPITULASI PENGUMPULAN PERANGKAT PEMBELAJARAN FTK ${periodLabel.toUpperCase()} (ekspor ${exportedAt})`;
  ftk.getCell("A1").font = { bold: true, size: 13 };
  const header = ftk.getRow(3);
  header.values = [
    "No",
    "Prodi",
    "Nama Dosen",
    "Nama Mata Kuliah",
    "Semester",
    "SKS MK",
    ...DOC_HEADER_LABELS,
    "Jumlah SKS Diampu",
    "Kelengkapan",
  ];
  styleHeader(header);

  const sksByLecturer = new Map<string, number>();
  for (const row of rows) sksByLecturer.set(lecturerLabel(row), (sksByLecturer.get(lecturerLabel(row)) ?? 0) + row.sks);

  // Baris sudah terurut per dosen; kolom Jumlah SKS digabung per kelompok dosen seperti berkas aslinya.
  const sksColumn = 7 + PERANGKAT_DOC_TYPES.length;
  let groupStart = 4;
  rows.forEach((row, i) => {
    const rowNumber = 4 + i;
    const name = lecturerLabel(row);
    ftk.getRow(rowNumber).values = [
      i + 1,
      row.prodi,
      name,
      row.course_name,
      row.semester,
      row.sks,
      ...docMarks(row),
      sksByLecturer.get(name) ?? 0,
      `${percent(countSubmitted(row), PERANGKAT_DOC_TYPES.length)}%`,
    ];
    const next = rows[i + 1];
    if (!next || lecturerLabel(next) !== name) {
      if (rowNumber > groupStart) ftk.mergeCells(groupStart, sksColumn, rowNumber, sksColumn);
      groupStart = rowNumber + 1;
    }
  });
  [6, 10, 34, 42, 10, 8, 8, 8, 12, 10, 10, 12, 12].forEach((w, i) => (ftk.getColumn(i + 1).width = w));
  ftk.getColumn(sksColumn).alignment = { vertical: "middle", horizontal: "center" };
  ftk.views = [{ state: "frozen", ySplit: 3 }];

  const prodiList = [...new Set(rows.map((r) => r.prodi))].sort();
  for (const prodi of prodiList) {
    const sheet = workbook.addWorksheet(prodi);
    sheet.getCell("A1").value = `REKAPITULASI PENGUMPULAN PERANGKAT PEMBELAJARAN PRODI ${prodi} FTK ${periodLabel.toUpperCase()}`;
    sheet.getCell("A1").font = { bold: true, size: 13 };
    const prodiHeader = sheet.getRow(3);
    prodiHeader.values = ["No", "Nama Dosen", "Nama Mata Kuliah", "Semester", "SKS MK", ...DOC_HEADER_LABELS, "Belum"];
    styleHeader(prodiHeader);
    rows
      .filter((r) => r.prodi === prodi)
      .sort((a, b) => a.semester - b.semester || lecturerLabel(a).localeCompare(lecturerLabel(b), "id"))
      .forEach((row, i) => {
        sheet.getRow(4 + i).values = [
          i + 1,
          lecturerLabel(row),
          row.course_name,
          row.semester,
          row.sks,
          ...docMarks(row),
          missingDocs(row).map((d) => DOC_LABELS[d]).join(", ") || "-",
        ];
      });
    [6, 34, 42, 10, 8, 8, 8, 12, 10, 10, 36].forEach((w, i) => (sheet.getColumn(i + 1).width = w));
    sheet.views = [{ state: "frozen", ySplit: 3 }];
  }

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
