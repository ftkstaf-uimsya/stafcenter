import { NextRequest, NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/auth/session";
import { commitInventarisImport, loadInventarisData, loadRoomRefs } from "@/lib/inventaris-ftk/data";
import { parseInventarisWorkbook } from "@/lib/inventaris-ftk/excel";
import { planInventarisImport } from "@/lib/inventaris-ftk/import-plan";
import { InventarisError, errorResponseBody, requireInventarisContext } from "@/lib/inventaris-ftk/server";
import type { InventarisImportSummary } from "@/types/inventaris-ftk";

export const dynamic = "force-dynamic";

const MAX_EXCEL_BYTES = 5 * 1024 * 1024;

/**
 * mode=preview: baca & bandingkan dengan data lama. mode=commit: validasi ulang lalu simpan.
 * overwrite=0: baris yang sudah ada dan berbeda dilewati (hanya data baru yang ditambahkan).
 */
export async function POST(request: NextRequest) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.error }, { status: 403 });
  }

  try {
    const { supabase } = await requireInventarisContext();
    const form = await request.formData();
    const file = form.get("file");
    const mode = form.get("mode") === "commit" ? "commit" : "preview";
    const overwrite = form.get("overwrite") !== "0";

    if (!(file instanceof File) || file.size === 0) {
      throw new InventarisError("Pilih berkas Excel (.xlsx) terlebih dahulu.", 400);
    }
    if (file.size > MAX_EXCEL_BYTES) throw new InventarisError("Ukuran berkas Excel maksimal 5 MB.", 400);
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      throw new InventarisError("Hanya berkas .xlsx yang didukung.", 400);
    }

    let parsed;
    try {
      parsed = await parseInventarisWorkbook(Buffer.from(await file.arrayBuffer()));
    } catch (error) {
      throw new InventarisError(error instanceof Error ? error.message : "Berkas Excel tidak dapat dibaca.", 400);
    }

    const [existing, rooms] = await Promise.all([loadInventarisData(supabase), loadRoomRefs(supabase)]);
    const plan = planInventarisImport(parsed, rooms, existing, overwrite);

    if (mode === "preview") {
      return NextResponse.json<InventarisImportSummary>(plan.summary, { status: 200 });
    }
    if (plan.summary.errors.length > 0) {
      throw new InventarisError(
        `Masih ada ${plan.summary.errors.length} masalah pada berkas. Perbaiki Excel lalu unggah ulang.`,
        400
      );
    }
    const saved = await commitInventarisImport(supabase, plan);
    return NextResponse.json({
      message: saved > 0 ? `${saved} baris Inventaris FTK tersimpan.` : "Tidak ada perubahan yang perlu disimpan.",
    });
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
