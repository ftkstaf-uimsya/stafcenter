import { NextResponse } from "next/server";
import { MAHASISWA_INPUT_SELECT } from "@/lib/tugas-akhir/data";
import { TaError, publicErrorResponseBody, requireSupabase, toTaError } from "@/lib/tugas-akhir/server";
import { requireStudentId } from "@/lib/tugas-akhir/student-session";
import type { TaRiwayatPendaftaran, TaStatusMahasiswa } from "@/types/tugas-akhir";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const id = await requireStudentId();
    const supabase = requireSupabase();
    const [mahasiswa, riwayat] = await Promise.all([
      supabase.from("ta_mahasiswa").select(MAHASISWA_INPUT_SELECT).eq("id", id).maybeSingle(),
      supabase
        .from("ta_pendaftaran")
        .select("id, jenis_ujian, status, catatan, created_at")
        .eq("mahasiswa_id", id)
        .order("created_at", { ascending: false }),
    ]);
    if (mahasiswa.error) throw toTaError(mahasiswa.error);
    if (riwayat.error) throw toTaError(riwayat.error);
    if (!mahasiswa.data) throw new TaError("Data Anda sudah tidak ada. Hubungi staf fakultas.", 401);
    return NextResponse.json<TaStatusMahasiswa>(
      {
        mahasiswa: mahasiswa.data as unknown as TaStatusMahasiswa["mahasiswa"],
        riwayat: riwayat.data as TaRiwayatPendaftaran[],
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    const { body, status } = publicErrorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
