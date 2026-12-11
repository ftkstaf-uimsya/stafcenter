import { NextRequest, NextResponse } from "next/server";
import { loadRekapPerangkat } from "@/lib/rekap-perangkat/data";
import { errorResponseBody, requirePerangkatContext } from "@/lib/rekap-perangkat/server";
import type { RekapPerangkatData } from "@/types/rekap-perangkat";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { supabase } = await requirePerangkatContext();
    const data = await loadRekapPerangkat(supabase, request.nextUrl.searchParams.get("period"));
    return NextResponse.json<RekapPerangkatData>(data, { status: 200 });
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
