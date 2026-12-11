import { NextResponse } from "next/server";
import { loadTugasAkhir } from "@/lib/tugas-akhir/data";
import { errorResponseBody, requireTaContext } from "@/lib/tugas-akhir/server";
import type { TugasAkhirData } from "@/types/tugas-akhir";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { session, supabase } = await requireTaContext();
    return NextResponse.json<TugasAkhirData>(await loadTugasAkhir(supabase, session));
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
