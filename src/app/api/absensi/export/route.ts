import { NextRequest, NextResponse } from "next/server";
import { loadCatatanRange, loadPeserta, loadSettings } from "@/lib/absensi/data";
import { buildAbsensiWorkbook } from "@/lib/absensi/excel";
import { MONTH_PATTERN, jakartaDate, monthRange } from "@/lib/absensi/rekap";
import { AbsensiError, errorResponseBody, requireAbsensiContext } from "@/lib/absensi/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { supabase } = await requireAbsensiContext();
    const month = request.nextUrl.searchParams.get("month") || "";
    if (!MONTH_PATTERN.test(month)) throw new AbsensiError("Bulan rekap tidak valid.", 400);
    const { from, to } = monthRange(month);
    const [peserta, settings, catatan] = await Promise.all([
      loadPeserta(supabase),
      loadSettings(supabase),
      loadCatatanRange(supabase, from, to),
    ]);
    const today = jakartaDate(new Date());
    const buffer = await buildAbsensiWorkbook({ month, peserta, settings, catatan, today });
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Rekap_Absensi_FTK_${month}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
