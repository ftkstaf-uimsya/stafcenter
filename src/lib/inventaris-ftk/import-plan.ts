import {
  SHEET_LOGS,
  SHEET_OFFICE,
  SHEET_ROOMS,
  type ParsedInventarisWorkbook,
} from "@/lib/inventaris-ftk/excel";
import { createRoomResolver, itemKey, type RoomRef } from "@/lib/inventaris-ftk/normalize";
import type {
  InventarisFtkData,
  InventarisImportChange,
  InventarisImportIssue,
  InventarisImportSummary,
  InventarisSheetKey,
  InventarisSheetSummary,
} from "@/types/inventaris-ftk";

export const MAX_CHANGES_SHOWN = 40;

export interface CountRow {
  room_id: string;
  item_name: string;
  unit: string;
  quantity: number;
}

export interface NoteRow {
  room_id: string;
  note: string;
}

export interface LogRow {
  room_id: string;
  item_name: string;
  good_qty: number;
  minor_damage_qty: number;
  major_damage_qty: number;
  description: string | null;
  follow_up: string | null;
  checked_on: string;
}

export interface OfficeRow {
  item_code: string;
  category: string;
  name: string;
  spec: string | null;
  location: string | null;
  unit: string;
  good_qty: number;
  minor_damage_qty: number;
  major_damage_qty: number;
  notes: string | null;
}

export interface InventarisImportPlan {
  summary: InventarisImportSummary;
  counts: CountRow[];
  notes: NoteRow[];
  logs: LogRow[];
  office: OfficeRow[];
}

/** Bandingkan satu baris berkas dengan data lama → baru / ubah / sama. */
class SheetTally<T> {
  readonly summary: InventarisSheetSummary;
  readonly rows: T[] = [];

  constructor(
    key: InventarisSheetKey,
    label: string,
    private readonly overwrite: boolean
  ) {
    this.summary = { key, label, created: 0, updated: 0, unchanged: 0, changes: [] };
  }

  add(row: T, before: string | null, after: string, label: string) {
    if (before === null) {
      this.summary.created += 1;
      this.rows.push(row);
    } else if (before === after) {
      this.summary.unchanged += 1;
    } else {
      this.summary.updated += 1;
      if (this.summary.changes.length < MAX_CHANGES_SHOWN) {
        this.summary.changes.push({ label, before, after } satisfies InventarisImportChange);
      }
      if (this.overwrite) this.rows.push(row);
    }
  }
}

const qtyText = (good: number, minor: number, major: number) => `Baik ${good} · RR ${minor} · RB ${major}`;

export function planInventarisImport(
  parsed: ParsedInventarisWorkbook,
  rooms: RoomRef[],
  existing: InventarisFtkData,
  overwrite: boolean
): InventarisImportPlan {
  const errors: InventarisImportIssue[] = [...parsed.errors];
  const warnings: InventarisImportIssue[] = [...parsed.warnings];
  const resolve = createRoomResolver(rooms);
  const roomCode = new Map(rooms.map((r) => [r.id, r.code]));

  // Satu pesan per label ruang yang tidak dikenali, bukan per sel.
  const roomCache = new Map<string, string | null>();
  const resolveRoom = (label: string, sheet: string, rowNumber: number): string | null => {
    const cacheKey = `${sheet}|${label.toUpperCase()}`;
    if (roomCache.has(cacheKey)) return roomCache.get(cacheKey) ?? null;
    const result = resolve(label);
    const id = "room" in result ? result.room.id : null;
    if ("error" in result) errors.push({ sheet, rowNumber, message: result.error });
    roomCache.set(cacheKey, id);
    return id;
  };

  // Ruang Kelas — jumlah barang. Nama barang mengikuti ejaan yang sudah tersimpan agar tidak dobel.
  const countTally = new SheetTally<CountRow>("ruang", "Jumlah barang per ruang", overwrite);
  const existingCounts = new Map(existing.counts.map((c) => [`${c.room_id}|${itemKey(c.item_name)}`, c]));
  const knownItemNames = new Map(existing.counts.map((c) => [itemKey(c.item_name), c.item_name]));
  for (const c of parsed.counts) {
    const roomId = resolveRoom(c.roomLabel, SHEET_ROOMS, c.rowNumber);
    if (!roomId) continue;
    const itemName = knownItemNames.get(itemKey(c.itemName)) ?? c.itemName;
    const old = existingCounts.get(`${roomId}|${itemKey(itemName)}`);
    countTally.add(
      { room_id: roomId, item_name: itemName, unit: c.unit, quantity: c.quantity },
      old ? `${old.quantity} ${old.unit}` : null,
      `${c.quantity} ${c.unit}`,
      `${roomCode.get(roomId)} · ${itemName}`
    );
  }

  // Ruang Kelas — catatan per ruang.
  const noteTally = new SheetTally<NoteRow>("catatan", "Catatan ruang", overwrite);
  const existingNotes = new Map(existing.notes.map((n) => [n.room_id, n.note]));
  for (const n of parsed.notes) {
    const roomId = resolveRoom(n.roomLabel, SHEET_ROOMS, 0);
    if (!roomId) continue;
    noteTally.add({ room_id: roomId, note: n.note }, existingNotes.get(roomId) ?? null, n.note, roomCode.get(roomId) ?? n.roomLabel);
  }

  // Log Kondisi Kelas — kunci: ruang + barang + tanggal cek.
  const logTally = new SheetTally<LogRow>("log", "Log kondisi kelas", overwrite);
  const existingLogs = new Map(
    existing.logs.map((l) => [`${l.room_id}|${itemKey(l.item_name)}|${l.checked_on}`, l])
  );
  const seenLogs = new Map<string, number>();
  for (const l of parsed.logs) {
    const roomId = resolveRoom(l.roomLabel, SHEET_LOGS, l.rowNumber);
    if (!roomId) continue;
    const key = `${roomId}|${itemKey(l.itemName)}|${l.checkedOn}`;
    if (seenLogs.has(key)) {
      errors.push({
        sheet: SHEET_LOGS,
        rowNumber: l.rowNumber,
        message: `Ruang, barang, dan tanggal sama dengan baris ${seenLogs.get(key)}. Gabungkan jumlahnya dalam satu baris.`,
      });
      continue;
    }
    seenLogs.set(key, l.rowNumber);
    const old = existingLogs.get(key);
    const describe = (good: number, minor: number, major: number, desc: string | null, follow: string | null) =>
      `${qtyText(good, minor, major)} · ${desc ?? "-"} · ${follow ?? "-"}`;
    logTally.add(
      {
        room_id: roomId,
        item_name: old?.item_name ?? l.itemName,
        good_qty: l.good,
        minor_damage_qty: l.minor,
        major_damage_qty: l.major,
        description: l.description,
        follow_up: l.followUp,
        checked_on: l.checkedOn,
      },
      old ? describe(old.good_qty, old.minor_damage_qty, old.major_damage_qty, old.description, old.follow_up) : null,
      describe(l.good, l.minor, l.major, l.description, l.followUp),
      `${roomCode.get(roomId)} · ${l.itemName} · ${l.checkedOn}`
    );
  }

  // Kantor FTK — kunci: Kode Draft.
  const officeTally = new SheetTally<OfficeRow>("kantor", "Barang kantor FTK", overwrite);
  const existingOffice = new Map(existing.officeItems.map((o) => [o.item_code.toUpperCase(), o]));
  const seenCodes = new Map<string, number>();
  for (const o of parsed.office) {
    if (seenCodes.has(o.code)) {
      errors.push({ sheet: SHEET_OFFICE, rowNumber: o.rowNumber, message: `Kode ${o.code} sudah dipakai di baris ${seenCodes.get(o.code)}.` });
      continue;
    }
    seenCodes.set(o.code, o.rowNumber);
    const describe = (x: OfficeRow) =>
      `${x.name} · ${x.category} · ${x.spec ?? "-"} · ${x.location ?? "-"} · ${x.unit} · ${qtyText(x.good_qty, x.minor_damage_qty, x.major_damage_qty)} · ${x.notes ?? "-"}`;
    const row: OfficeRow = {
      item_code: o.code,
      category: o.category,
      name: o.name,
      spec: o.spec,
      location: o.location,
      unit: o.unit,
      good_qty: o.good,
      minor_damage_qty: o.minor,
      major_damage_qty: o.major,
      notes: o.notes,
    };
    const old = existingOffice.get(o.code);
    officeTally.add(row, old ? describe(old) : null, describe(row), `${o.code} · ${o.name}`);
  }

  return {
    summary: {
      sheets: [countTally.summary, noteTally.summary, logTally.summary, officeTally.summary],
      errors,
      warnings,
      overwrite,
    },
    counts: countTally.rows,
    notes: noteTally.rows,
    logs: logTally.rows,
    office: officeTally.rows,
  };
}
