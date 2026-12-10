import { NextRequest, NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/auth/session";
import { parseJadwalWorkbook } from "@/lib/akademik/excel";
import {
  commitScheduleImport,
  loadMasterSnapshot,
  toExistingMasters,
} from "@/lib/akademik/import-commit";
import { planScheduleImport } from "@/lib/akademik/import-plan";
import { parsePeriodKey } from "@/lib/akademik/schedule";
import { AkademikError, errorResponseBody, requireJadwalContext } from "@/lib/akademik/server";
import { PRODI_LABELS } from "@/lib/supabase/seed-data";
import type { ScheduleImportSummary } from "@/types/akademik";

export const dynamic = "force-dynamic";

const MAX_EXCEL_BYTES = 5 * 1024 * 1024;

/**
 * mode=preview: baca & validasi saja. mode=commit: validasi ulang di server lalu simpan.
 * Berkas dikirim ulang saat commit agar server tidak memercayai hasil pratinjau dari klien.
 */
export async function POST(request: NextRequest) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.error }, { status: 403 });
  }

  try {
    const { supabase } = await requireJadwalContext();
    const form = await request.formData();
    const file = form.get("file");
    const period = String(form.get("period") ?? "");
    const mode = form.get("mode") === "commit" ? "commit" : "preview";

    if (!parsePeriodKey(period)) throw new AkademikError("Periode akademik tidak valid.", 400);
    if (!(file instanceof File) || file.size === 0) {
      throw new AkademikError("Pilih berkas Excel (.xlsx) terlebih dahulu.", 400);
    }
    if (file.size > MAX_EXCEL_BYTES) throw new AkademikError("Ukuran berkas Excel maksimal 5 MB.", 400);
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      throw new AkademikError("Hanya berkas .xlsx yang didukung.", 400);
    }

    let parsed;
    try {
      parsed = await parseJadwalWorkbook(Buffer.from(await file.arrayBuffer()));
    } catch (error) {
      throw new AkademikError(error instanceof Error ? error.message : "Berkas Excel tidak dapat dibaca.", 400);
    }

    const snapshot = await loadMasterSnapshot(supabase);
    const plan = planScheduleImport(period, parsed.rows, parsed.errors, PRODI_LABELS, toExistingMasters(snapshot));

    if (mode === "preview") {
      return NextResponse.json<ScheduleImportSummary>(plan.summary, { status: 200 });
    }
    if (plan.summary.errors.length > 0) {
      throw new AkademikError(
        `Masih ada ${plan.summary.errors.length} baris bermasalah. Perbaiki Excel lalu unggah ulang.`,
        400
      );
    }
    const saved = await commitScheduleImport(supabase, period, plan.sessions);
    return NextResponse.json({ message: `${saved} sesi kuliah tersimpan untuk periode ini.` });
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
