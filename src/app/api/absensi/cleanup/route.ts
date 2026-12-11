import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { loadSettings } from "@/lib/absensi/data";
import { ABSENSI_BUCKET, AbsensiError, errorResponseBody, requireSupabase, toAbsensiError } from "@/lib/absensi/server";

export const dynamic = "force-dynamic";

const BATCH_SIZE = 100;
const MAX_BATCHES = 20;

function isAuthorizedCron(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET || "";
  const header = request.headers.get("authorization") || "";
  const expected = `Bearer ${secret}`;
  return (
    secret.length >= 16 &&
    header.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(header), Buffer.from(expected))
  );
}

/** Dipanggil cron harian Vercel (vercel.json): hapus foto absen yang melewati masa simpan. Datanya tetap. */
export async function GET(request: NextRequest) {
  try {
    if (!isAuthorizedCron(request)) throw new AbsensiError("Tidak diizinkan.", 401);
    const supabase = requireSupabase();
    const settings = await loadSettings(supabase);
    const cutoff = new Date(Date.now() - settings.foto_retensi_hari * 86_400_000).toISOString();
    let removed = 0;

    for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
      const res = await supabase
        .from("absensi_catatan")
        .select("id, photo_path")
        .not("photo_path", "is", null)
        .is("photo_deleted_at", null)
        .lt("recorded_at", cutoff)
        .limit(BATCH_SIZE);
      if (res.error) throw toAbsensiError(res.error);
      const rows = (res.data || []) as { id: string; photo_path: string }[];
      if (rows.length === 0) break;

      const removal = await supabase.storage.from(ABSENSI_BUCKET).remove(rows.map((r) => r.photo_path));
      if (removal.error) throw new AbsensiError(`Gagal menghapus foto lama: ${removal.error.message}`, 500);
      const update = await supabase
        .from("absensi_catatan")
        .update({ photo_deleted_at: new Date().toISOString() })
        .in(
          "id",
          rows.map((r) => r.id)
        );
      if (update.error) throw toAbsensiError(update.error);
      removed += rows.length;
    }
    return NextResponse.json({ removed });
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
