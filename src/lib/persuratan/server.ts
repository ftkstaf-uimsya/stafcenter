import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { canAccessPage } from "@/lib/auth/permissions";
import { getVerifiedServerSession, type SessionStaffPayload } from "@/lib/auth/session";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { SarprasPageKey } from "@/types/sarpras";

export const PERSURATAN_BUCKET = "persuratan-files";
export const PERSURATAN_PAGE_KEYS: SarprasPageKey[] = [
  "persuratan-keluar",
  "persuratan-ttd",
  "persuratan-template",
];
export const SIGNED_URL_TTL_SECONDS = 300;

export class PersuratanError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

export interface PersuratanContext {
  session: SessionStaffPayload;
  supabase: SupabaseClient;
}

export async function requirePersuratanContext(): Promise<PersuratanContext> {
  const session = await getVerifiedServerSession();
  if (!session) {
    throw new PersuratanError("Sesi staf tidak valid atau telah berakhir.", 401);
  }
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    throw new PersuratanError("Konfigurasi server Supabase belum lengkap.", 503);
  }
  return { session, supabase };
}

export function hasAnyPersuratanAccess(session: SessionStaffPayload): boolean {
  return PERSURATAN_PAGE_KEYS.some((key) => canAccessPage(session, key));
}

export function requirePage(session: SessionStaffPayload, pageKey: SarprasPageKey): void {
  if (!canAccessPage(session, pageKey)) {
    throw new PersuratanError("Akun Anda tidak memiliki izin untuk aksi persuratan ini.", 403);
  }
}

// Akun pejabat dibaca langsung dari database (bukan dari cookie) agar pencabutan tautan langsung berlaku.
export async function getLinkedOfficialId(
  supabase: SupabaseClient,
  staffId: string
): Promise<string | null> {
  const { data, error } = await supabase
    .from("staff_accounts")
    .select("official_id")
    .eq("id", staffId)
    .maybeSingle();
  if (error) throw toPersuratanError(error);
  return (data?.official_id as string | null | undefined) ?? null;
}

export function sha256Hex(input: string | Buffer | Uint8Array): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function getRequestOrigin(request: NextRequest): string {
  return request.headers.get("origin") || request.nextUrl.origin;
}

interface DbErrorLike {
  message?: string;
  code?: string;
}

export function toPersuratanError(error: DbErrorLike): PersuratanError {
  const message = error.message || "";
  if (
    error.code === "42P01" ||
    error.code === "42703" ||
    error.code === "PGRST205" ||
    error.code === "PGRST204" ||
    (/surat_|persuratan_|official_id|id_label/.test(message) &&
      /does not exist|schema cache/.test(message))
  ) {
    return new PersuratanError(
      "Tabel Persuratan belum dibuat. Jalankan migrasi supabase/migrations/014_persuratan.sql di SQL Editor Supabase.",
      503
    );
  }
  if (error.code === "23505") {
    return new PersuratanError("Data dengan kode atau nomor yang sama sudah ada.", 409);
  }
  if (error.code === "23503") {
    return new PersuratanError(
      "Data masih dipakai oleh data lain (misalnya klasifikasi yang dipakai template atau surat), sehingga tidak dapat dihapus.",
      409
    );
  }
  return new PersuratanError(message || "Terjadi kesalahan pada database persuratan.", 500);
}

export function errorResponseBody(error: unknown): { body: { error: string }; status: number } {
  if (error instanceof PersuratanError) {
    return { body: { error: error.message }, status: error.status };
  }
  const message = error instanceof Error ? error.message : "Terjadi kesalahan tak terduga.";
  return { body: { error: message }, status: 500 };
}
