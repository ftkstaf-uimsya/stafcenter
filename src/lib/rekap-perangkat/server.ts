import type { SupabaseClient } from "@supabase/supabase-js";
import { canAccessPage } from "@/lib/auth/permissions";
import { getVerifiedServerSession, type SessionStaffPayload } from "@/lib/auth/session";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const REKAP_PERANGKAT_PAGE_KEY = "rekap-perangkat" as const;
export const PERANGKAT_BUCKET = "perangkat-files";
export const SIGNED_URL_TTL_SECONDS = 120;
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class PerangkatError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

export interface PerangkatContext {
  session: SessionStaffPayload;
  supabase: SupabaseClient;
}

export async function requirePerangkatContext(): Promise<PerangkatContext> {
  const session = await getVerifiedServerSession();
  if (!session) {
    throw new PerangkatError("Sesi staf tidak valid atau telah berakhir.", 401);
  }
  if (!canAccessPage(session, REKAP_PERANGKAT_PAGE_KEY)) {
    throw new PerangkatError("Akun Anda tidak memiliki akses ke menu Rekap Perangkat.", 403);
  }
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    throw new PerangkatError("Konfigurasi server Supabase belum lengkap.", 503);
  }
  return { session, supabase };
}

export function requireUuid(value: unknown, label: string): string {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
    throw new PerangkatError(`${label} tidak valid.`, 400);
  }
  return value;
}

interface DbErrorLike {
  message?: string;
  code?: string;
}

export function toPerangkatError(error: DbErrorLike): PerangkatError {
  const message = error.message || "";
  if (
    error.code === "42P01" ||
    error.code === "PGRST200" ||
    error.code === "PGRST205" ||
    (/perangkat_(pengampu|dokumen)/.test(message) && /does not exist|schema cache|Could not find/.test(message))
  ) {
    return new PerangkatError(
      "Tabel Rekap Perangkat belum dibuat. Jalankan migrasi supabase/migrations/019_rekap_perangkat.sql di SQL Editor Supabase.",
      503
    );
  }
  if (error.code === "23505") {
    return new PerangkatError("Data yang sama baru saja disimpan staf lain. Muat ulang halaman lalu coba lagi.", 409);
  }
  if (error.code === "23503") {
    return new PerangkatError("Baris rekap, mata kuliah, atau dosen yang dipilih tidak ditemukan.", 400);
  }
  return new PerangkatError(message || "Terjadi kesalahan pada database Rekap Perangkat.", 500);
}

export function errorResponseBody(error: unknown): { body: { error: string }; status: number } {
  if (error instanceof PerangkatError) {
    return { body: { error: error.message }, status: error.status };
  }
  const message = error instanceof Error ? error.message : "Terjadi kesalahan tak terduga.";
  return { body: { error: message }, status: 500 };
}

/** Tanggal hari ini di WIB dalam format YYYY-MM-DD. */
export function todayJakarta(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}
