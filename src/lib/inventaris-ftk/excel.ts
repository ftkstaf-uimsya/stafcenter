import ExcelJS from "exceljs";
import { MAX_ITEM_NAME, MAX_OFFICE_NAME, cleanText, parseQuantity } from "@/lib/inventaris-ftk/normalize";
import type {
  InventarisImportIssue,
  OfficeInventoryItem,
  RoomConditionLog,
  RoomInventoryCount,
  RoomInventoryNote,
} from "@/types/inventaris-ftk";

export const SHEET_ROOMS = "Ruang Kelas";
export const SHEET_LOGS = "Log Kondisi Kelas";
export const SHEET_OFFICE = "Kantor FTK";
const HEADER_SCAN_ROWS = 15;

export interface ParsedRoomCount {
  rowNumber: number;
  roomLabel: string;
  itemName: string;
  unit: string;
  quantity: number;
}

export interface ParsedRoomNote {
  roomLabel: string;
  note: string;
}

export interface ParsedConditionLog {
  rowNumber: number;
  roomLabel: string;
  itemName: string;
  good: number;
  minor: number;
  major: number;
  description: string | null;
  followUp: string | null;
  checkedOn: string;
}

export interface ParsedOfficeItem {
  rowNumber: number;
  code: string;
  category: string;
  name: string;
  spec: string | null;
  location: string | null;
  unit: string;
  good: number;
  minor: number;
  major: number;
  notes: string | null;
}

export interface ParsedInventarisWorkbook {
  roomColumns: string[];
  counts: ParsedRoomCount[];
  notes: ParsedRoomNote[];
  logs: ParsedConditionLog[];
  office: ParsedOfficeItem[];
  errors: InventarisImportIssue[];
  warnings: InventarisImportIssue[];
}

type CellPrimitive = string | number | Date | null;

/** Nilai sel apa adanya; rumus dibaca dari hasil terakhir yang tersimpan di berkas. */
function cellPrimitive(value: ExcelJS.CellValue): CellPrimitive {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" || typeof value === "number") return value;
  if (typeof value === "boolean") return value ? "Ya" : "";
  if (value instanceof Date) return value;
  if (typeof value === "object") {
    if ("result" in value) return cellPrimitive((value.result ?? null) as ExcelJS.CellValue);
    if ("richText" in value && Array.isArray(value.richText)) return value.richText.map((p) => p.text).join("");
    if ("text" in value && value.text !== undefined) return String(value.text);
  }
  return null;
}

function isFormula(value: ExcelJS.CellValue): boolean {
  return typeof value === "object" && value !== null && ("formula" in value || "sharedFormula" in value);
}

function textOf(cell: ExcelJS.Cell, max = 500): string {
  const value = cellPrimitive(cell.value);
  return value instanceof Date ? "" : cleanText(value ?? "", max);
}

function normalizeHeader(text: string): string {
  return text.replace(/[*:]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
}

/** Tanggal Excel (sel tanggal, nomor seri, "YYYY-MM-DD", atau "DD/MM/YYYY") → "YYYY-MM-DD". */
function toIsoDate(value: CellPrimitive): string | null {
  if (value === null || value === "") return null;
  let date: Date | null = null;
  if (value instanceof Date) date = value;
  else if (typeof value === "number" && value > 20000 && value < 80000) {
    date = new Date(Date.UTC(1899, 11, 30) + Math.round(value) * 86_400_000);
  } else if (typeof value === "string") {
    const text = value.trim();
    const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    const dmy = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
    if (iso) date = new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));
    else if (dmy) date = new Date(Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])));
  }
  if (!date || Number.isNaN(date.getTime())) return null;
  // Tanggal tanpa jam dari Excel terbaca sebagai tengah malam UTC.
  return date.toISOString().slice(0, 10);
}

interface HeaderMatch {
  rowNumber: number;
  columns: Map<string, number>;
}

/** Cari baris judul kolom di 15 baris pertama berdasarkan teks judul wajib. */
function findHeader(sheet: ExcelJS.Worksheet, required: string[]): HeaderMatch | null {
  for (let r = 1; r <= Math.min(HEADER_SCAN_ROWS, sheet.rowCount); r += 1) {
    const columns = new Map<string, number>();
    sheet.getRow(r).eachCell((cell, col) => {
      const key = normalizeHeader(textOf(cell));
      if (key && !columns.has(key)) columns.set(key, col);
    });
    if (required.every((h) => columns.has(h))) return { rowNumber: r, columns };
  }
  return null;
}

function findSheet(workbook: ExcelJS.Workbook, name: string): ExcelJS.Worksheet | undefined {
  const target = name.toLowerCase();
  return workbook.worksheets.find((ws) => ws.name.trim().toLowerCase() === target);
}

function readQuantity(
  cell: ExcelJS.Cell,
  label: string,
  push: (message: string) => void
): number | null {
  const qty = parseQuantity(cellPrimitive(cell.value));
  if (Number.isNaN(qty)) {
    push(`${label} "${textOf(cell, 30)}" harus bilangan bulat ≥ 0.`);
    return null;
  }
  return qty;
}

function parseRoomSheet(sheet: ExcelJS.Worksheet, out: ParsedInventarisWorkbook) {
  const issue = (rowNumber: number, message: string) => out.errors.push({ sheet: SHEET_ROOMS, rowNumber, message });
  const header = findHeader(sheet, ["nama barang / fasilitas", "satuan"]);
  if (!header) {
    issue(0, 'Judul kolom "Nama Barang / Fasilitas" dan "Satuan" tidak ditemukan.');
    return;
  }
  const nameCol = header.columns.get("nama barang / fasilitas") as number;
  const unitCol = header.columns.get("satuan") as number;
  const headerRow = sheet.getRow(header.rowNumber);

  const roomCols: { col: number; label: string }[] = [];
  for (let col = unitCol + 1; col <= sheet.columnCount; col += 1) {
    const label = textOf(headerRow.getCell(col), 60);
    if (!label || /^(total|ruang terisi)/i.test(label)) break;
    roomCols.push({ col, label });
  }
  out.roomColumns = roomCols.map((c) => c.label);
  if (roomCols.length === 0) {
    issue(header.rowNumber, "Tidak ada kolom ruang setelah kolom Satuan.");
    return;
  }

  const seenItems = new Map<string, number>();
  const notes = new Map<string, string[]>();
  for (let r = header.rowNumber + 1; r <= sheet.rowCount; r += 1) {
    const row = sheet.getRow(r);
    const first = textOf(row.getCell(1), 60).toUpperCase();
    const name = textOf(row.getCell(nameCol), MAX_ITEM_NAME);
    const isSummaryRow = /^(TOTAL|JUMLAH|CATATAN|KETERANGAN)/.test(first) || /^TOTAL/i.test(name);

    if (name && !isSummaryRow) {
      const key = name.toLowerCase();
      if (seenItems.has(key)) {
        issue(r, `Barang "${name}" sudah ada di baris ${seenItems.get(key)}.`);
        continue;
      }
      seenItems.set(key, r);
      const unit = textOf(row.getCell(unitCol), 20) || "Unit";
      for (const { col, label } of roomCols) {
        const qty = readQuantity(row.getCell(col), `Jumlah ${name} di ${label}`, (m) => issue(r, m));
        if (qty !== null) out.counts.push({ rowNumber: r, roomLabel: label, itemName: name, unit, quantity: qty });
      }
      continue;
    }

    // Baris catatan: teks biasa (bukan rumus/angka) di bawah kolom ruang.
    for (const { col, label } of roomCols) {
      const cell = row.getCell(col);
      const value = cellPrimitive(cell.value);
      if (isFormula(cell.value) || typeof value !== "string") continue;
      const text = cleanText(value, 500);
      if (text && Number.isNaN(Number(text))) notes.set(label, [...(notes.get(label) ?? []), text]);
    }
  }
  for (const [roomLabel, parts] of notes) out.notes.push({ roomLabel, note: parts.join("; ").slice(0, 1000) });
}

function parseLogSheet(sheet: ExcelJS.Worksheet, out: ParsedInventarisWorkbook) {
  const issue = (rowNumber: number, message: string) => out.errors.push({ sheet: SHEET_LOGS, rowNumber, message });
  const header = findHeader(sheet, ["ruangan", "nama barang", "tanggal cek"]);
  if (!header) {
    issue(0, 'Judul kolom "Ruangan", "Nama Barang", dan "Tanggal Cek" tidak ditemukan.');
    return;
  }
  const col = (name: string) => header.columns.get(name) ?? 0;
  const [roomCol, nameCol, dateCol] = [col("ruangan"), col("nama barang"), col("tanggal cek")];
  const goodCol = col("baik");
  const minorCol = col("rusak ringan");
  const majorCol = col("rusak berat");
  const descCol = col("keterangan / detail kerusakan") || col("keterangan");
  const followCol = col("tindak lanjut");

  for (let r = header.rowNumber + 1; r <= sheet.rowCount; r += 1) {
    const row = sheet.getRow(r);
    const roomLabel = textOf(row.getCell(roomCol), 60);
    const itemName = textOf(row.getCell(nameCol), MAX_ITEM_NAME);
    if (!roomLabel && !itemName) continue;
    if (!roomLabel || !itemName) {
      issue(r, "Ruangan dan Nama Barang wajib diisi bersamaan.");
      continue;
    }
    const checkedOn = toIsoDate(cellPrimitive(row.getCell(dateCol).value));
    if (!checkedOn) {
      issue(r, "Tanggal Cek kosong atau tidak valid.");
      continue;
    }
    const errorsBefore = out.errors.length;
    const qty = (c: number, label: string) =>
      c ? (readQuantity(row.getCell(c), label, (m) => issue(r, m)) ?? 0) : 0;
    const log: ParsedConditionLog = {
      rowNumber: r,
      roomLabel,
      itemName,
      good: qty(goodCol, "Baik"),
      minor: qty(minorCol, "Rusak Ringan"),
      major: qty(majorCol, "Rusak Berat"),
      description: descCol ? textOf(row.getCell(descCol)) || null : null,
      followUp: followCol ? textOf(row.getCell(followCol), 60) || null : null,
      checkedOn,
    };
    if (out.errors.length === errorsBefore) out.logs.push(log);
  }
}

function parseOfficeSheet(sheet: ExcelJS.Worksheet, out: ParsedInventarisWorkbook) {
  const issue = (rowNumber: number, message: string) => out.errors.push({ sheet: SHEET_OFFICE, rowNumber, message });
  const header = findHeader(sheet, ["kode draft", "nama barang / alat"]);
  if (!header) {
    issue(0, 'Judul kolom "Kode Draft" dan "Nama Barang / Alat" tidak ditemukan.');
    return;
  }
  const col = (name: string) => header.columns.get(name) ?? 0;
  const text = (row: ExcelJS.Row, c: number, max: number) => (c ? textOf(row.getCell(c), max) : "");

  for (let r = header.rowNumber + 1; r <= sheet.rowCount; r += 1) {
    const row = sheet.getRow(r);
    const code = text(row, col("kode draft"), 30).toUpperCase();
    const name = text(row, col("nama barang / alat"), MAX_OFFICE_NAME);
    if (!name) continue; // baris templat kosong
    if (!code) {
      issue(r, `Kode Draft untuk "${name}" wajib diisi.`);
      continue;
    }
    const errorsBefore = out.errors.length;
    const qty = (c: number, label: string) =>
      c ? (readQuantity(row.getCell(c), label, (m) => issue(r, m)) ?? 0) : 0;
    const item: ParsedOfficeItem = {
      rowNumber: r,
      code,
      name,
      category: text(row, col("kategori"), 80) || "Lainnya",
      spec: text(row, col("merk / spesifikasi"), 150) || null,
      location: text(row, col("sub-ruang / lokasi"), 120) || null,
      unit: text(row, col("satuan"), 20) || "Unit",
      good: qty(col("baik"), "Baik"),
      minor: qty(col("rusak ringan"), "Rusak Ringan"),
      major: qty(col("rusak berat"), "Rusak Berat"),
      notes: text(row, col("keterangan"), 500) || null,
    };
    if (out.errors.length !== errorsBefore) continue;
    if (item.good + item.minor + item.major === 0) {
      out.warnings.push({ sheet: SHEET_OFFICE, rowNumber: r, message: `Jumlah kondisi "${name}" belum diisi (tercatat 0).` });
    }
    out.office.push(item);
  }
}

export async function parseInventarisWorkbook(buffer: Buffer): Promise<ParsedInventarisWorkbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  const out: ParsedInventarisWorkbook = {
    roomColumns: [],
    counts: [],
    notes: [],
    logs: [],
    office: [],
    errors: [],
    warnings: [],
  };
  const parsers: [string, (s: ExcelJS.Worksheet, o: ParsedInventarisWorkbook) => void][] = [
    [SHEET_ROOMS, parseRoomSheet],
    [SHEET_LOGS, parseLogSheet],
    [SHEET_OFFICE, parseOfficeSheet],
  ];
  let found = 0;
  for (const [name, parse] of parsers) {
    const sheet = findSheet(workbook, name);
    if (!sheet) {
      out.warnings.push({ sheet: name, rowNumber: 0, message: `Sheet "${name}" tidak ada; data menu ini tidak diubah.` });
      continue;
    }
    found += 1;
    parse(sheet, out);
  }
  if (found === 0) {
    throw new Error(`Berkas tidak berisi sheet "${SHEET_ROOMS}", "${SHEET_LOGS}", atau "${SHEET_OFFICE}".`);
  }
  return out;
}

/* ---------- Ekspor (format sama dengan berkas impor) ---------- */

interface ExportInput {
  rooms: { id: string; code: string }[];
  counts: RoomInventoryCount[];
  notes: RoomInventoryNote[];
  logs: RoomConditionLog[];
  officeItems: OfficeInventoryItem[];
}

const HEADER_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A5F" } };

function styleHeader(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });
}

function addTitle(sheet: ExcelJS.Worksheet, title: string) {
  sheet.getCell("A1").value = title;
  sheet.getCell("A1").font = { bold: true, size: 13 };
}

export async function buildInventarisWorkbook(input: ExportInput, exportedAt: string): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "FTK UIMSYA";
  const roomCode = new Map(input.rooms.map((r) => [r.id, r.code]));
  const codeOf = (id: string) => roomCode.get(id) ?? "?";

  // Sheet Ruang Kelas: matriks barang × ruang.
  const roomIds = [...new Set([...input.counts.map((c) => c.room_id), ...input.notes.map((n) => n.room_id)])].sort((a, b) =>
    codeOf(a).localeCompare(codeOf(b), "id", { numeric: true })
  );
  const items = new Map<string, { name: string; unit: string; qty: Map<string, number> }>();
  for (const c of input.counts) {
    const key = c.item_name.toLowerCase();
    const entry = items.get(key) ?? { name: c.item_name, unit: c.unit, qty: new Map<string, number>() };
    entry.qty.set(c.room_id, c.quantity);
    items.set(key, entry);
  }
  const rooms = workbook.addWorksheet(SHEET_ROOMS);
  addTitle(rooms, `MATRIKS INVENTARIS RUANG KELAS FTK UIMSYA (ekspor ${exportedAt})`);
  const roomHeader = rooms.getRow(3);
  roomHeader.values = ["No", "Nama Barang / Fasilitas", "Satuan", ...roomIds.map(codeOf), "Total Unit"];
  styleHeader(roomHeader);
  let rowIndex = 4;
  [...items.values()].forEach((item, i) => {
    const quantities = roomIds.map((id) => item.qty.get(id) ?? null);
    const total = quantities.reduce<number>((sum, q) => sum + (q ?? 0), 0);
    rooms.getRow(rowIndex).values = [i + 1, item.name, item.unit, ...quantities, total];
    rowIndex += 1;
  });
  const noteByRoom = new Map(input.notes.map((n) => [n.room_id, n.note]));
  rooms.getRow(rowIndex).values = ["CATATAN", "", "", ...roomIds.map((id) => noteByRoom.get(id) ?? null)];
  rooms.getRow(rowIndex).font = { italic: true };
  rooms.getColumn(2).width = 30;
  rooms.views = [{ state: "frozen", xSplit: 3, ySplit: 3 }];

  // Sheet Log Kondisi Kelas.
  const logs = workbook.addWorksheet(SHEET_LOGS);
  addTitle(logs, "LOG KONDISI & TEMUAN KERUSAKAN RUANG KELAS");
  const logHeader = logs.getRow(3);
  logHeader.values = [
    "No",
    "Ruangan",
    "Nama Barang",
    "Baik",
    "Rusak Ringan",
    "Rusak Berat",
    "Total",
    "Keterangan / Detail Kerusakan",
    "Tindak Lanjut",
    "Tanggal Cek",
  ];
  styleHeader(logHeader);
  input.logs.forEach((log, i) => {
    const row = logs.getRow(4 + i);
    row.values = [
      i + 1,
      codeOf(log.room_id),
      log.item_name,
      log.good_qty,
      log.minor_damage_qty,
      log.major_damage_qty,
      log.good_qty + log.minor_damage_qty + log.major_damage_qty,
      log.description,
      log.follow_up,
      new Date(`${log.checked_on}T00:00:00Z`),
    ];
    row.getCell(10).numFmt = "dd/mm/yyyy";
  });
  [6, 12, 24, 8, 12, 12, 8, 40, 20, 14].forEach((w, i) => (logs.getColumn(i + 1).width = w));

  // Sheet Kantor FTK.
  const office = workbook.addWorksheet(SHEET_OFFICE);
  addTitle(office, "INVENTARIS PERLENGKAPAN & PERALATAN KANTOR FTK");
  const officeHeader = office.getRow(3);
  officeHeader.values = [
    "No",
    "Kode Draft",
    "Kategori",
    "Nama Barang / Alat",
    "Merk / Spesifikasi",
    "Sub-Ruang / Lokasi",
    "Satuan",
    "Total Unit",
    "Baik",
    "Rusak Ringan",
    "Rusak Berat",
    "Keterangan",
  ];
  styleHeader(officeHeader);
  input.officeItems.forEach((item, i) => {
    office.getRow(4 + i).values = [
      i + 1,
      item.item_code,
      item.category,
      item.name,
      item.spec,
      item.location,
      item.unit,
      item.good_qty + item.minor_damage_qty + item.major_damage_qty,
      item.good_qty,
      item.minor_damage_qty,
      item.major_damage_qty,
      item.notes,
    ];
  });
  [6, 14, 22, 32, 22, 24, 8, 10, 8, 12, 12, 30].forEach((w, i) => (office.getColumn(i + 1).width = w));

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
