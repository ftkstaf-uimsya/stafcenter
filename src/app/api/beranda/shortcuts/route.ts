import { NextRequest, NextResponse } from "next/server";
import { canAccessPage } from "@/lib/auth/permissions";
import {
  getVerifiedServerSession,
  verifySameOriginRequest,
} from "@/lib/auth/session";
import { parseShortcutIds } from "@/lib/beranda/shortcuts";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Kolom/tabel yang belum ada: 42xxx dari PostgreSQL, PGRSTxxx dari cache skema PostgREST.
const MISSING_SCHEMA_CODES = new Set(["42703", "42P01", "PGRST204", "PGRST205"]);

const fail = (error: string, status: number) =>
  NextResponse.json({ error }, { status });

function databaseFailure(error: { code?: string; message: string }) {
  if (error.code && MISSING_SCHEMA_CODES.has(error.code)) {
    return fail("Pintasan belum aktif: jalankan migrasi 022.", 503);
  }
  console.error("[beranda/shortcuts]", error.message);
  return fail("Pintasan gagal diproses oleh database.", 500);
}

export async function GET() {
  const session = await getVerifiedServerSession();
  if (!session) return fail("Sesi staf tidak valid atau telah berakhir.", 401);
  const supabase = getSupabaseServerClient();
  if (!supabase) return fail("Konfigurasi server Supabase belum lengkap.", 503);

  const { data, error } = await supabase
    .from("staff_workspace_preferences")
    .select("home_shortcuts")
    .eq("staff_id", session.id)
    .maybeSingle();
  if (error) return databaseFailure(error);
  return NextResponse.json({ shortcuts: data?.home_shortcuts ?? [] });
}

export async function PUT(request: NextRequest) {
  const sameOrigin = verifySameOriginRequest(request);
  if (!sameOrigin.ok) return fail(sameOrigin.error, 403);

  const session = await getVerifiedServerSession();
  if (!session) return fail("Sesi staf tidak valid atau telah berakhir.", 401);
  const supabase = getSupabaseServerClient();
  if (!supabase) return fail("Konfigurasi server Supabase belum lengkap.", 503);

  const body: unknown = await request.json().catch(() => null);
  const raw = body && typeof body === "object" && "shortcuts" in body ? body.shortcuts : null;
  const parsed = parseShortcutIds(raw, (pageKey) => canAccessPage(session, pageKey));
  if (!parsed.ok) return fail(parsed.error, 400);

  const { error } = await supabase.from("staff_workspace_preferences").upsert(
    {
      staff_id: session.id,
      home_shortcuts: parsed.ids,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "staff_id" }
  );
  if (error) return databaseFailure(error);
  return NextResponse.json({ shortcuts: parsed.ids });
}
