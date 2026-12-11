import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { canAccessPage } from "@/lib/auth/permissions";
import { getVerifiedServerSession, type SessionStaffPayload } from "@/lib/auth/session";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const ABSENSI_PAGE_KEY = "absensi" as const;
export const ABSENSI_BUCKET = "absensi-foto";
export const SIGNED_URL_TTL_SECONDS = 120;
export const MAX_PHOTO_BYTES = 512 * 1024;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Kode lama dari migrasi (32 heksa) dan kode baru dari server (22 karakter base64url). */
const LINK_TOKEN_PATTERN = /^[A-Za-z0-9_-]{20,40}$/;

export class AbsensiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string
  ) {
    super(message);
  }
}

export function requireSupabase(): SupabaseClient {
  const supabase = getSupabaseServerClient();
  if (!supabase) throw new AbsensiError("Konfigurasi server Supabase belum lengkap.", 503);
  return supabase;
}

export interface AbsensiContext {
  session: SessionStaffPayload;
  supabase: SupabaseClient;
}

export async function requireAbsensiContext(): Promise<AbsensiContext> {
  const session = await getVerifiedServerSession();
  if (!session) throw new AbsensiError("Sesi staf tidak valid atau telah berakhir.", 401);
  if (!canAccessPage(session, ABSENSI_PAGE_KEY)) {
    throw new AbsensiError("Akun Anda tidak memiliki akses ke menu Absensi Dosen & Staf.", 403);
  }
  return { session, supabase: requireSupabase() };
}

export function requireMasterAdmin(session: SessionStaffPayload): void {
  if (session.role !== "master_admin") {
    throw new AbsensiError("Zona dan aturan absensi hanya bisa diubah oleh Master Admin.", 403);
  }
}

export function requireUuid(value: unknown, label: string): string {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) throw new AbsensiError(`${label} tidak valid.`, 400);
  return value;
}

export function requireLinkToken(value: unknown): string {
  if (typeof value !== "string" || !LINK_TOKEN_PATTERN.test(value)) {
    throw new AbsensiError("Link absen tidak dikenal atau sudah diganti. Minta link terbaru ke admin fakultas.", 404);
  }
  return value;
}

export const newLinkToken = () => crypto.randomBytes(16).toString("base64url");

interface DbErrorLike {
  message?: string;
  code?: string;
}

const MISSING_SCHEMA_CODES = new Set(["42P01", "42703", "PGRST200", "PGRST204", "PGRST205"]);

export function toAbsensiError(error: DbErrorLike): AbsensiError {
  const message = error.message || "";
  if ((error.code && MISSING_SCHEMA_CODES.has(error.code)) || /absensi_\w+.*(does not exist|schema cache)/.test(message)) {
    return new AbsensiError(
      "Tabel Absensi belum dibuat. Jalankan migrasi supabase/migrations/023_absensi.sql di SQL Editor Supabase.",
      503
    );
  }
  if (error.code === "23505") return new AbsensiError("Data yang sama sudah tersimpan. Muat ulang halaman lalu coba lagi.", 409);
  if (error.code === "23503") return new AbsensiError("Data rujukan tidak ditemukan. Muat ulang halaman.", 400);
  if (error.code === "23514") return new AbsensiError("Isian di luar batas yang diizinkan.", 400);
  return new AbsensiError(message || "Terjadi kesalahan pada database Absensi.", 500);
}

export function errorResponseBody(error: unknown): { body: { error: string; code?: string }; status: number } {
  if (error instanceof AbsensiError) {
    return { body: error.code ? { error: error.message, code: error.code } : { error: error.message }, status: error.status };
  }
  return { body: { error: error instanceof Error ? error.message : "Terjadi kesalahan tak terduga." }, status: 500 };
}

/** Untuk halaman publik: galat server tidak menampilkan detail database atau migrasi. */
export function publicErrorResponseBody(error: unknown): { body: { error: string; code?: string }; status: number } {
  const result = errorResponseBody(error);
  if (result.status < 500) return result;
  console.error("[absen/public]", result.body.error);
  return { body: { error: "Layanan absen sedang tidak tersedia. Coba lagi beberapa saat lagi." }, status: result.status };
}

export function clientIp(request: NextRequest): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() || request.headers.get("x-real-ip")?.trim() || "local"
  );
}

export const RATE_LIMITS = {
  lookup: { scope: "absen-lookup", limit: 600, windowSeconds: 900 },
  submit: { scope: "absen-submit", limit: 120, windowSeconds: 3600 },
} as const;

/** Memakai ulang fungsi database ta_hit_rate_limit (migrasi 020); nilai di-hash agar IP tidak tersimpan apa adanya. */
export async function enforceRateLimit(
  supabase: SupabaseClient,
  rule: { scope: string; limit: number; windowSeconds: number },
  value: string
): Promise<void> {
  const key = `${rule.scope}:${crypto.createHash("sha256").update(value).digest("hex")}`;
  const { data, error } = await supabase.rpc("ta_hit_rate_limit", {
    p_key: key,
    p_limit: rule.limit,
    p_window_seconds: rule.windowSeconds,
  });
  if (error) throw toAbsensiError(error);
  if (data !== true) throw new AbsensiError("Terlalu banyak percobaan. Tunggu beberapa saat lalu coba lagi.", 429);
}

/** Satu kalimat bersih: spasi dirapikan, dipotong ke batas panjang. */
export function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}
