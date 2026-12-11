import { NextResponse } from "next/server";
import { loadInventarisData } from "@/lib/inventaris-ftk/data";
import { errorResponseBody, requireInventarisContext } from "@/lib/inventaris-ftk/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { supabase } = await requireInventarisContext();
    return NextResponse.json(await loadInventarisData(supabase), { status: 200 });
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
