import type { SupabaseClient } from "@supabase/supabase-js";
import { canAccessPage, TUGAS_AKHIR_PAGE_KEYS } from "@/lib/auth/permissions";
import { getVerifiedServerSession, type SessionStaffPayload } from "@/lib/auth/session";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { InputError } from "@/lib/tugas-akhir/validate";
import type { SarprasPageKey } from "@/types/sarpras";

export const TA_BUCKET = "ta-berkas";
export const SIGNED_URL_TTL_SECONDS = 120;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class TaError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

export function requireSupabase(): SupabaseClient {
  const supabase = getSupabaseServerClient();
  if (!supabase) throw new TaError("Konfigurasi server Supabase belum lengkap.", 503);
  return supabase;
}

/** Tanpa pageKey: cukup punya salah satu halaman Tugas Akhir. */
export async function requireTaContext(
  pageKey?: SarprasPageKey
): Promise<{ session: SessionStaffPayload; supabase: SupabaseClient }> {
  const session = await getVerifiedServerSession();
  if (!session) throw new TaError("Sesi staf tidak valid atau telah berakhir.", 401);
  const accepted = pageKey ? [pageKey] : TUGAS_AKHIR_PAGE_KEYS;
  if (!accepted.some((key) => canAccessPage(session, key))) {
    throw new TaError("Akun Anda tidak memiliki akses ke menu Tugas Akhir ini.", 403);
  }
  return { session, supabase: requireSupabase() };
}

export function requireUuid(value: unknown, label: string): string {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) throw new TaError(`${label} tidak valid.`, 400);
  return value;
}

interface DbErrorLike {
  message?: string;
  code?: string;
}

const MISSING_SCHEMA_CODES = new Set(["42P01", "42883", "PGRST200", "PGRST202", "PGRST205"]);

export function toTaError(error: DbErrorLike): TaError {
  if (error.code && MISSING_SCHEMA_CODES.has(error.code)) {
    return new TaError(
      "Tabel Tugas Akhir belum dibuat. Jalankan migrasi supabase/migrations/020_tugas_akhir_sita.sql di SQL Editor Supabase.",
      503
    );
  }
  if (error.code === "23505") return new TaError("NIM ini sudah terdaftar.", 409);
  return new TaError(error.message || "Terjadi kesalahan pada database Tugas Akhir.", 500);
}

export function errorResponseBody(error: unknown): { body: { error: string }; status: number } {
  if (error instanceof TaError) return { body: { error: error.message }, status: error.status };
  if (error instanceof InputError) return { body: { error: error.message }, status: 400 };
  return { body: { error: error instanceof Error ? error.message : "Terjadi kesalahan tak terduga." }, status: 500 };
}

/** Untuk halaman publik: galat server tidak menampilkan detail database atau migrasi. */
export function publicErrorResponseBody(error: unknown): { body: { error: string }; status: number } {
  const result = errorResponseBody(error);
  if (result.status < 500) return result;
  console.error("[tugas-akhir/public]", result.body.error);
  return { body: { error: "Layanan sedang tidak tersedia. Coba lagi beberapa saat lagi." }, status: result.status };
}

/** Tanggal hari ini di WIB dalam format YYYY-MM-DD. */
export function todayJakarta(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}
