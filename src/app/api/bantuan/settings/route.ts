import { NextRequest, NextResponse } from "next/server";
import {
  getVerifiedServerSession,
  verifySameOriginRequest,
} from "@/lib/auth/session";
import {
  HELP_SETTINGS_COLUMNS,
  parseHelpSettings,
} from "@/lib/bantuan/help-settings";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Tabel yang belum ada: 42P01 dari PostgreSQL, PGRST205 dari cache skema PostgREST.
const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205"]);

const fail = (error: string, status: number) =>
  NextResponse.json({ error }, { status });

function databaseFailure(error: { code?: string; message: string }) {
  if (error.code && MISSING_TABLE_CODES.has(error.code)) {
    return fail("Pengaturan kontak belum aktif: jalankan migrasi 021.", 503);
  }
  console.error("[bantuan/settings]", error.message);
  return fail("Pengaturan kontak gagal diproses oleh database.", 500);
}

export async function GET() {
  const session = await getVerifiedServerSession();
  if (!session) return fail("Sesi staf tidak valid atau telah berakhir.", 401);
  const supabase = getSupabaseServerClient();
  if (!supabase) return fail("Konfigurasi server Supabase belum lengkap.", 503);

  const { data, error } = await supabase
    .from("help_settings")
    .select(HELP_SETTINGS_COLUMNS)
    .eq("id", 1)
    .maybeSingle();
  if (error) return databaseFailure(error);
  if (!data) {
    return fail("Pengaturan kontak belum diisi: jalankan migrasi 021.", 404);
  }
  return NextResponse.json({ settings: data });
}

export async function PATCH(request: NextRequest) {
  const sameOrigin = verifySameOriginRequest(request);
  if (!sameOrigin.ok) return fail(sameOrigin.error, 403);

  const session = await getVerifiedServerSession();
  if (!session) return fail("Sesi staf tidak valid atau telah berakhir.", 401);
  if (session.role !== "master_admin") {
    return fail("Hanya Master Admin yang dapat mengubah kontak bantuan.", 403);
  }
  const supabase = getSupabaseServerClient();
  if (!supabase) return fail("Konfigurasi server Supabase belum lengkap.", 503);

  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return fail("Format data tidak valid.", 400);
  }
  const parsed = parseHelpSettings(body);
  if (!parsed.ok) return fail(parsed.error, 400);

  const { data, error } = await supabase
    .from("help_settings")
    .upsert({
      id: 1,
      ...parsed.data,
      updated_at: new Date().toISOString(),
      updated_by: session.id,
    })
    .select(HELP_SETTINGS_COLUMNS)
    .single();
  if (error) return databaseFailure(error);
  return NextResponse.json({ settings: data });
}
