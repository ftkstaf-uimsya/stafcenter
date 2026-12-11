import { NextRequest, NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/auth/session";
import { loadMahasiswa } from "@/lib/tugas-akhir/data";
import { parseTaWorkbook, planTaImport } from "@/lib/tugas-akhir/excel";
import { TaError, errorResponseBody, requireTaContext, toTaError } from "@/lib/tugas-akhir/server";
import type { TaImportSummary } from "@/types/tugas-akhir";

export const dynamic = "force-dynamic";

const MAX_EXCEL_BYTES = 4 * 1024 * 1024;

/** mode=preview hanya membandingkan; mode=commit menyimpan baris baru & berubah per NIM. */
export async function POST(request: NextRequest) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403 });

  try {
    const { supabase } = await requireTaContext("ta-rekap");
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw new TaError("Pilih berkas Excel (.xlsx) terlebih dahulu.", 400);
    }
    if (file.size > MAX_EXCEL_BYTES) throw new TaError("Ukuran berkas Excel maksimal 4 MB.", 400);
    if (!file.name.toLowerCase().endsWith(".xlsx")) throw new TaError("Hanya berkas .xlsx yang didukung.", 400);

    let parsed;
    try {
      parsed = await parseTaWorkbook(Buffer.from(await file.arrayBuffer()));
    } catch (error) {
      throw new TaError(error instanceof Error ? error.message : "Berkas Excel tidak dapat dibaca.", 400);
    }
    const { summary, upserts } = planTaImport(parsed, await loadMahasiswa(supabase));
    if (form.get("mode") !== "commit") return NextResponse.json<TaImportSummary>(summary);

    if (upserts.length === 0) return NextResponse.json({ message: "Tidak ada data baru atau berubah." });
    const updated_at = new Date().toISOString();
    const { error } = await supabase
      .from("ta_mahasiswa")
      .upsert(upserts.map((row) => ({ ...row, updated_at })), { onConflict: "nim" });
    if (error) throw toTaError(error);
    return NextResponse.json({ message: `${summary.baru} mahasiswa baru dan ${summary.diubah} perubahan tersimpan.` });
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
