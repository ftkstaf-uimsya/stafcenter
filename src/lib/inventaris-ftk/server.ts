import type { SupabaseClient } from "@supabase/supabase-js";
import { canAccessPage } from "@/lib/auth/permissions";
import { getVerifiedServerSession, type SessionStaffPayload } from "@/lib/auth/session";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const INVENTARIS_FTK_PAGE_KEY = "inventaris-ftk" as const;

export class InventarisError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

export interface InventarisContext {
  session: SessionStaffPayload;
  supabase: SupabaseClient;
}

export async function requireInventarisContext(): Promise<InventarisContext> {
  const session = await getVerifiedServerSession();
  if (!session) {
    throw new InventarisError("Sesi staf tidak valid atau telah berakhir.", 401);
  }
  if (!canAccessPage(session, INVENTARIS_FTK_PAGE_KEY)) {
    throw new InventarisError("Akun Anda tidak memiliki akses ke menu Inventaris FTK.", 403);
  }
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    throw new InventarisError("Konfigurasi server Supabase belum lengkap.", 503);
  }
  return { session, supabase };
}

interface DbErrorLike {
  message?: string;
  code?: string;
}

export function toInventarisError(error: DbErrorLike): InventarisError {
  if (error.code === "42P01" || error.code === "PGRST205") {
    return new InventarisError(
      "Tabel Inventaris FTK belum dibuat. Jalankan migrasi supabase/migrations/018_inventaris_ftk.sql di SQL Editor Supabase.",
      503
    );
  }
  if (error.code === "23505") {
    return new InventarisError("Data dengan kunci yang sama sudah ada (ruang/barang/tanggal atau kode barang).", 409);
  }
  if (error.code === "23503") {
    return new InventarisError("Ruang yang dipilih tidak ditemukan di Data Master Ruangan.", 400);
  }
  if (error.code === "23514") {
    return new InventarisError("Jumlah tidak boleh negatif dan nama barang wajib diisi.", 400);
  }
  return new InventarisError(error.message || "Terjadi kesalahan pada database Inventaris FTK.", 500);
}

export function errorResponseBody(error: unknown): { body: { error: string }; status: number } {
  if (error instanceof InventarisError) {
    return { body: { error: error.message }, status: error.status };
  }
  const message = error instanceof Error ? error.message : "Terjadi kesalahan tak terduga.";
  return { body: { error: message }, status: 500 };
}

export const COUNT_COLUMNS = "id, room_id, item_name, unit, quantity, updated_at";
export const NOTE_COLUMNS = "room_id, note, updated_at";
export const LOG_COLUMNS =
  "id, room_id, item_name, good_qty, minor_damage_qty, major_damage_qty, description, follow_up, checked_on, updated_at";
export const OFFICE_COLUMNS =
  "id, item_code, category, name, spec, location, unit, good_qty, minor_damage_qty, major_damage_qty, notes, updated_at";
