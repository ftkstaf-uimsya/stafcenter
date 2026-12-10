import type { SupabaseClient } from "@supabase/supabase-js";
import { canAccessPage } from "@/lib/auth/permissions";
import { getVerifiedServerSession, type SessionStaffPayload } from "@/lib/auth/session";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const JADWAL_PAGE_KEY = "jadwal-kuliah" as const;

export class AkademikError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** Bentrok ruang/dosen boleh disimpan bila staf mengonfirmasi. */
    readonly canOverride?: boolean
  ) {
    super(message);
  }
}

export interface AkademikContext {
  session: SessionStaffPayload;
  supabase: SupabaseClient;
}

export async function requireJadwalContext(): Promise<AkademikContext> {
  const session = await getVerifiedServerSession();
  if (!session) {
    throw new AkademikError("Sesi staf tidak valid atau telah berakhir.", 401);
  }
  if (!canAccessPage(session, JADWAL_PAGE_KEY)) {
    throw new AkademikError("Akun Anda tidak memiliki akses ke menu Jadwal Kuliah.", 403);
  }
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    throw new AkademikError("Konfigurasi server Supabase belum lengkap.", 503);
  }
  return { session, supabase };
}

interface DbErrorLike {
  message?: string;
  code?: string;
}

export function toAkademikError(error: DbErrorLike): AkademikError {
  const message = error.message || "";
  if (
    error.code === "42P01" ||
    error.code === "42883" ||
    error.code === "PGRST202" ||
    error.code === "PGRST205" ||
    (/course_schedules|replace_course_schedules/.test(message) &&
      /does not exist|schema cache|Could not find/.test(message))
  ) {
    return new AkademikError(
      "Tabel Jadwal Kuliah belum dibuat. Jalankan migrasi supabase/migrations/015_jadwal_kuliah.sql dan 016_penyelarasan_dosen_makul.sql di SQL Editor Supabase.",
      503
    );
  }
  if (error.code === "42703" || error.code === "PGRST204" || error.code === "42P10") {
    return new AkademikError(
      "Struktur Data Master belum diperbarui. Jalankan migrasi supabase/migrations/016_penyelarasan_dosen_makul.sql di SQL Editor Supabase.",
      503
    );
  }
  if (error.code === "23505") {
    return new AkademikError("Sesi dengan kelas, mata kuliah, hari, dan jam mulai yang sama sudah ada.", 409);
  }
  if (error.code === "23503") {
    return new AkademikError("Kelas, mata kuliah, dosen, atau ruang yang dipilih tidak ditemukan.", 400);
  }
  return new AkademikError(message || "Terjadi kesalahan pada database jadwal kuliah.", 500);
}

export function errorResponseBody(error: unknown): {
  body: { error: string; canOverride?: boolean };
  status: number;
} {
  if (error instanceof AkademikError) {
    const body = error.canOverride === undefined
      ? { error: error.message }
      : { error: error.message, canOverride: error.canOverride };
    return { body, status: error.status };
  }
  const message = error instanceof Error ? error.message : "Terjadi kesalahan tak terduga.";
  return { body: { error: message }, status: 500 };
}
