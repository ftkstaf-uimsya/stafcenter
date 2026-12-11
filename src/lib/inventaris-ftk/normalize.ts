import type {
  ConditionLogInput,
  ConditionQuantities,
  OfficeItemInput,
  RoomCountInput,
} from "@/types/inventaris-ftk";

export const MAX_ITEM_NAME = 120;
export const MAX_OFFICE_NAME = 150;
export const MAX_ROOM_ITEMS = 60;
const MAX_QUANTITY = 100_000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Rapikan spasi, potong sesuai batas kolom; string kosong bila bukan teks. */
export function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string" && typeof value !== "number") return "";
  return String(value).replace(/\s+/g, " ").trim().slice(0, max);
}

export function optionalText(value: unknown, max: number): string | null {
  return cleanText(value, max) || null;
}

/** Kunci pembanding nama barang: tidak peka huruf besar/kecil & spasi. */
export function itemKey(name: string): string {
  return cleanText(name, MAX_OFFICE_NAME).toLowerCase();
}

/**
 * Kunci pencocokan kode ruang dari Excel ke Data Master Ruangan.
 * Menyamakan ejaan yang ditemukan di berkas (Mikro/Micro, Teacing, Lap/Lab) serta spasi & tanda hubung.
 */
export function roomMatchKey(code: string): string {
  return code
    .toUpperCase()
    .replace(/^LAP\b/, "LAB")
    .replace(/MIKRO/g, "MICRO")
    .replace(/TEACING/g, "TEACHING")
    .replace(/[\s-]+/g, "");
}

export interface RoomRef {
  id: string;
  code: string;
}

export type RoomResolution = { room: RoomRef } | { error: string };

export function createRoomResolver(rooms: RoomRef[]): (label: string) => RoomResolution {
  const byExact = new Map<string, RoomRef>();
  const byKey = new Map<string, RoomRef[]>();
  for (const room of rooms) {
    byExact.set(room.code.trim().toUpperCase(), room);
    const key = roomMatchKey(room.code);
    byKey.set(key, [...(byKey.get(key) ?? []), room]);
  }
  return (label) => {
    const exact = byExact.get(label.trim().toUpperCase());
    if (exact) return { room: exact };
    const candidates = byKey.get(roomMatchKey(label)) ?? [];
    if (candidates.length === 1) return { room: candidates[0] };
    if (candidates.length > 1) {
      return { error: `Ruang "${label}" cocok dengan lebih dari satu ruang (${candidates.map((r) => r.code).join(", ")}).` };
    }
    return { error: `Ruang "${label}" belum ada di Data Master Ruangan.` };
  };
}

/** Jumlah unit: bilangan bulat ≥ 0. null bila kosong, NaN bila tidak valid. */
export function parseQuantity(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = typeof value === "number" ? value : Number(String(value).trim());
  if (!Number.isInteger(num) || num < 0 || num > MAX_QUANTITY) return Number.NaN;
  return num;
}

function requireQuantity(value: unknown, label: string): number {
  const qty = parseQuantity(value);
  if (qty === null) return 0;
  if (Number.isNaN(qty)) throw new Error(`${label} harus bilangan bulat 0–${MAX_QUANTITY}.`);
  return qty;
}

function readConditions(raw: Record<string, unknown>): ConditionQuantities {
  return {
    good_qty: requireQuantity(raw.good_qty, "Jumlah baik"),
    minor_damage_qty: requireQuantity(raw.minor_damage_qty, "Jumlah rusak ringan"),
    major_damage_qty: requireQuantity(raw.major_damage_qty, "Jumlah rusak berat"),
  };
}

function asRecord(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Data tidak valid.");
  return raw as Record<string, unknown>;
}

/** Validasi input dari form/API. Melempar Error dengan pesan siap tampil. */
export function parseConditionLogInput(raw: unknown): ConditionLogInput {
  const data = asRecord(raw);
  const room_id = cleanText(data.room_id, 36);
  const item_name = cleanText(data.item_name, MAX_ITEM_NAME);
  const checked_on = cleanText(data.checked_on, 10);
  if (!room_id) throw new Error("Ruangan wajib dipilih.");
  if (!item_name) throw new Error("Nama barang wajib diisi.");
  if (!DATE_PATTERN.test(checked_on)) throw new Error("Tanggal cek wajib diisi (YYYY-MM-DD).");
  return {
    room_id,
    item_name,
    checked_on,
    ...readConditions(data),
    description: optionalText(data.description, 500),
    follow_up: optionalText(data.follow_up, 60),
  };
}

export function parseOfficeItemInput(raw: unknown): OfficeItemInput {
  const data = asRecord(raw);
  const item_code = cleanText(data.item_code, 30).toUpperCase();
  const name = cleanText(data.name, MAX_OFFICE_NAME);
  if (!item_code) throw new Error("Kode barang wajib diisi.");
  if (!name) throw new Error("Nama barang wajib diisi.");
  return {
    item_code,
    name,
    category: cleanText(data.category, 80) || "Lainnya",
    spec: optionalText(data.spec, 150),
    location: optionalText(data.location, 120),
    unit: cleanText(data.unit, 20) || "Unit",
    ...readConditions(data),
    notes: optionalText(data.notes, 500),
  };
}

export function parseRoomCountInputs(raw: unknown): RoomCountInput[] {
  if (!Array.isArray(raw)) throw new Error("Daftar barang tidak valid.");
  if (raw.length > MAX_ROOM_ITEMS) throw new Error(`Maksimal ${MAX_ROOM_ITEMS} jenis barang per ruang.`);
  const seen = new Set<string>();
  return raw.map((entry) => {
    const data = asRecord(entry);
    const item_name = cleanText(data.item_name, MAX_ITEM_NAME);
    if (!item_name) throw new Error("Nama barang wajib diisi.");
    const key = itemKey(item_name);
    if (seen.has(key)) throw new Error(`Barang "${item_name}" tercantum lebih dari sekali.`);
    seen.add(key);
    const quantity = parseQuantity(data.quantity);
    if (Number.isNaN(quantity)) throw new Error(`Jumlah "${item_name}" harus bilangan bulat ≥ 0.`);
    return { item_name, unit: cleanText(data.unit, 20) || "Unit", quantity };
  });
}

export function totalUnits(item: ConditionQuantities): number {
  return item.good_qty + item.minor_damage_qty + item.major_damage_qty;
}
