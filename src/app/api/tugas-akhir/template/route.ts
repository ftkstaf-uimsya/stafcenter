import { NextResponse } from "next/server";
import { buildTaWorkbook } from "@/lib/tugas-akhir/excel";
import { errorResponseBody, requireTaContext } from "@/lib/tugas-akhir/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireTaContext("ta-rekap");
    const buffer = await buildTaWorkbook([]);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="Template_Tugas_Akhir_FTK.xlsx"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
