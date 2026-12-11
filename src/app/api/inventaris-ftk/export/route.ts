import { NextResponse } from "next/server";
import { buildInventarisWorkbook } from "@/lib/inventaris-ftk/excel";
import { loadInventarisData, loadRoomRefs } from "@/lib/inventaris-ftk/data";
import { errorResponseBody, requireInventarisContext } from "@/lib/inventaris-ftk/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { supabase } = await requireInventarisContext();
    const [data, rooms] = await Promise.all([loadInventarisData(supabase), loadRoomRefs(supabase)]);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
    const buffer = await buildInventarisWorkbook({ ...data, rooms }, today);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Inventaris_FTK_${today}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
