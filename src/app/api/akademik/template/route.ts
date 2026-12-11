import { NextResponse } from "next/server";
import { buildJadwalWorkbookBuffer } from "@/lib/akademik/excel";
import { errorResponseBody, requireJadwalContext } from "@/lib/akademik/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireJadwalContext();
    const buffer = await buildJadwalWorkbookBuffer();
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="Template_Impor_Jadwal_Kuliah_FTK_UIMSYA.xlsx"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
