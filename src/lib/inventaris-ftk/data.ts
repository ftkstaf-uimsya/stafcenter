import type { SupabaseClient } from "@supabase/supabase-js";
import type { InventarisImportPlan } from "@/lib/inventaris-ftk/import-plan";
import type { RoomRef } from "@/lib/inventaris-ftk/normalize";
import {
  COUNT_COLUMNS,
  LOG_COLUMNS,
  NOTE_COLUMNS,
  OFFICE_COLUMNS,
  toInventarisError,
} from "@/lib/inventaris-ftk/server";
import type {
  InventarisFtkData,
  OfficeInventoryItem,
  RoomConditionLog,
  RoomInventoryCount,
  RoomInventoryNote,
} from "@/types/inventaris-ftk";

const UPSERT_CHUNK = 500;

export async function loadInventarisData(supabase: SupabaseClient): Promise<InventarisFtkData> {
  const [counts, notes, logs, office] = await Promise.all([
    supabase.from("room_inventory_counts").select(COUNT_COLUMNS).order("item_name"),
    supabase.from("room_inventory_notes").select(NOTE_COLUMNS),
    supabase.from("room_condition_logs").select(LOG_COLUMNS).order("checked_on", { ascending: false }),
    supabase.from("office_inventory_items").select(OFFICE_COLUMNS).order("item_code"),
  ]);
  for (const res of [counts, notes, logs, office]) {
    if (res.error) throw toInventarisError(res.error);
  }
  return {
    counts: (counts.data || []) as RoomInventoryCount[],
    notes: (notes.data || []) as RoomInventoryNote[],
    logs: (logs.data || []) as RoomConditionLog[],
    officeItems: (office.data || []) as OfficeInventoryItem[],
  };
}

export async function loadRoomRefs(supabase: SupabaseClient): Promise<RoomRef[]> {
  const { data, error } = await supabase.from("rooms").select("id, code");
  if (error) throw toInventarisError(error);
  return (data || []) as RoomRef[];
}

async function upsertInChunks<T extends object>(
  supabase: SupabaseClient,
  table: string,
  rows: T[],
  onConflict: string
): Promise<void> {
  const updated_at = new Date().toISOString();
  for (let i = 0; i < rows.length; i += UPSERT_CHUNK) {
    const chunk = rows.slice(i, i + UPSERT_CHUNK).map((row) => ({ ...row, updated_at }));
    const { error } = await supabase.from(table).upsert(chunk, { onConflict });
    if (error) throw toInventarisError(error);
  }
}

/**
 * Simpan hasil rencana impor. Baris yang tidak ada di berkas tidak dihapus.
 * Upsert idempoten: bila gagal di tengah, impor ulang berkas yang sama akan melengkapinya.
 */
export async function commitInventarisImport(supabase: SupabaseClient, plan: InventarisImportPlan): Promise<number> {
  await upsertInChunks(supabase, "room_inventory_counts", plan.counts, "room_id,item_name");
  await upsertInChunks(supabase, "room_inventory_notes", plan.notes, "room_id");
  await upsertInChunks(supabase, "room_condition_logs", plan.logs, "room_id,item_name,checked_on");
  await upsertInChunks(supabase, "office_inventory_items", plan.office, "item_code");
  return plan.counts.length + plan.notes.length + plan.logs.length + plan.office.length;
}
