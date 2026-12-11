import { NextResponse } from "next/server";
import { loadMahasiswa } from "@/lib/tugas-akhir/data";
import { buildTaWorkbook } from "@/lib/tugas-akhir/excel";
import { errorResponseBody, requireTaContext, todayJakarta } from "@/lib/tugas-akhir/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { supabase } = await requireTaContext("ta-rekap");
    const buffer = await buildTaWorkbook(await loadMahasiswa(supabase));
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Rekap_Tugas_Akhir_FTK_${todayJakarta()}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
