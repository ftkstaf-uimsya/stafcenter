import { NextRequest, NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/auth/session";
import { assertPeriod, loadRowsForPeriod } from "@/lib/rekap-perangkat/data";
import { parsePerangkatWorkbook, planPerangkatImport } from "@/lib/rekap-perangkat/excel";
import {
  PerangkatError,
  errorResponseBody,
  requirePerangkatContext,
  toPerangkatError,
  todayJakarta,
} from "@/lib/rekap-perangkat/server";
import type { PerangkatImportSummary } from "@/types/rekap-perangkat";

export const dynamic = "force-dynamic";

const MAX_EXCEL_BYTES = 4 * 1024 * 1024;

/**
 * Pindahkan centang dari berkas rekap Excel lama. mode=preview hanya membandingkan;
 * mode=commit mencatat centang baru tanpa menyentuh dokumen yang sudah tercatat.
 */
export async function POST(request: NextRequest) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.error }, { status: 403 });
  }

  try {
    const { session, supabase } = await requirePerangkatContext();
    const form = await request.formData();
    const file = form.get("file");
    const period = assertPeriod(form.get("period"));
    const mode = form.get("mode") === "commit" ? "commit" : "preview";

    if (!(file instanceof File) || file.size === 0) {
      throw new PerangkatError("Pilih berkas Excel (.xlsx) terlebih dahulu.", 400);
    }
    if (file.size > MAX_EXCEL_BYTES) throw new PerangkatError("Ukuran berkas Excel maksimal 4 MB.", 400);
    if (!file.name.toLowerCase().endsWith(".xlsx")) throw new PerangkatError("Hanya berkas .xlsx yang didukung.", 400);

    let parsed;
    try {
      parsed = await parsePerangkatWorkbook(Buffer.from(await file.arrayBuffer()));
    } catch (error) {
      throw new PerangkatError(error instanceof Error ? error.message : "Berkas Excel tidak dapat dibaca.", 400);
    }

    const rows = await loadRowsForPeriod(supabase, period);
    if (rows.length === 0) {
      throw new PerangkatError("Rekap periode ini masih kosong. Klik Sinkronkan dari Jadwal dulu, lalu impor ulang.", 400);
    }
    const plan = planPerangkatImport(parsed, rows, period);

    if (mode === "preview") {
      return NextResponse.json<PerangkatImportSummary>(plan.summary, { status: 200 });
    }
    if (plan.marks.length === 0) {
      return NextResponse.json({ message: "Tidak ada centang baru yang perlu dicatat." });
    }
    const { error } = await supabase.from("perangkat_dokumen").upsert(
      plan.marks.map((mark) => ({
        ...mark,
        submitted_on: todayJakarta(),
        recorded_by: `Impor Excel (${session.fullName})`.slice(0, 150),
      })),
      { onConflict: "pengampu_id,doc_type", ignoreDuplicates: true }
    );
    if (error) throw toPerangkatError(error);
    return NextResponse.json({ message: `${plan.marks.length} centang dokumen dari Excel tercatat.` });
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
