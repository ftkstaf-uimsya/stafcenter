import { NextRequest, NextResponse } from "next/server";
import { findCatatan } from "@/lib/absensi/data";
import {
  ABSENSI_BUCKET,
  AbsensiError,
  SIGNED_URL_TTL_SECONDS,
  errorResponseBody,
  requireAbsensiContext,
  requireUuid,
} from "@/lib/absensi/server";

export const dynamic = "force-dynamic";

/** Foto bukti hanya untuk admin, lewat tautan bertanda tangan yang berlaku 2 menit. */
export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { supabase } = await requireAbsensiContext();
    const catatan = await findCatatan(supabase, requireUuid((await context.params).id, "Catatan absen"));
    if (!catatan.photo_path || catatan.photo_deleted_at) {
      throw new AbsensiError("Foto absen ini sudah dihapus sesuai masa simpan.", 404);
    }
    const { data, error } = await supabase.storage
      .from(ABSENSI_BUCKET)
      .createSignedUrl(catatan.photo_path, SIGNED_URL_TTL_SECONDS);
    if (error || !data) throw new AbsensiError("Gagal membuat tautan foto.", 500);
    return NextResponse.redirect(data.signedUrl, { status: 302, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
