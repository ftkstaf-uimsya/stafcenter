/** Menu Inventaris FTK: jumlah agregat barang per ruang & kantor (sumber "Inventaris FTK.xlsx"). */

export interface RoomInventoryCount {
  id: string;
  room_id: string;
  item_name: string;
  unit: string;
  quantity: number;
  updated_at: string;
}

export interface RoomInventoryNote {
  room_id: string;
  note: string;
  updated_at: string;
}

export interface ConditionQuantities {
  good_qty: number;
  minor_damage_qty: number;
  major_damage_qty: number;
}

export interface RoomConditionLog extends ConditionQuantities {
  id: string;
  room_id: string;
  item_name: string;
  description: string | null;
  follow_up: string | null;
  /** Format YYYY-MM-DD (tanggal WIB). */
  checked_on: string;
  updated_at: string;
}

export interface OfficeInventoryItem extends ConditionQuantities {
  id: string;
  item_code: string;
  category: string;
  name: string;
  spec: string | null;
  location: string | null;
  unit: string;
  notes: string | null;
  updated_at: string;
}

export interface InventarisFtkData {
  counts: RoomInventoryCount[];
  notes: RoomInventoryNote[];
  logs: RoomConditionLog[];
  officeItems: OfficeInventoryItem[];
}

export interface RoomCountInput {
  item_name: string;
  unit: string;
  /** null = hapus barang ini dari ruang. */
  quantity: number | null;
}

export type ConditionLogInput = Omit<RoomConditionLog, "id" | "updated_at">;
export type OfficeItemInput = Omit<OfficeInventoryItem, "id" | "updated_at">;

export type InventarisSheetKey = "ruang" | "catatan" | "log" | "kantor";

export interface InventarisImportIssue {
  sheet: string;
  rowNumber: number;
  message: string;
}

export interface InventarisImportChange {
  label: string;
  before: string;
  after: string;
}

export interface InventarisSheetSummary {
  key: InventarisSheetKey;
  label: string;
  created: number;
  updated: number;
  unchanged: number;
  /** Contoh perubahan yang akan menimpa data lama (dibatasi). */
  changes: InventarisImportChange[];
}

export interface InventarisImportSummary {
  sheets: InventarisSheetSummary[];
  errors: InventarisImportIssue[];
  warnings: InventarisImportIssue[];
  overwrite: boolean;
}
