import { NextRequest, NextResponse } from "next/server";
import { formatPeriodLabel } from "@/lib/akademik/schedule";
import { assertPeriod, loadRowsForPeriod } from "@/lib/rekap-perangkat/data";
import { buildPerangkatWorkbook } from "@/lib/rekap-perangkat/excel";
import { errorResponseBody, requirePerangkatContext, todayJakarta } from "@/lib/rekap-perangkat/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { supabase } = await requirePerangkatContext();
    const period = assertPeriod(request.nextUrl.searchParams.get("period"));
    const rows = await loadRowsForPeriod(supabase, period);
    const today = todayJakarta();
    const buffer = await buildPerangkatWorkbook(rows, formatPeriodLabel(period), today);
    const fileName = `Rekap_Perangkat_FTK_${period.replace(/\//g, "-")}_${today}.xlsx`;
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
