import { NextRequest, NextResponse } from "next/server";
import { loadAdminData } from "@/lib/absensi/data";
import { DATE_PATTERN, addDays, jakartaDate } from "@/lib/absensi/rekap";
import { AbsensiError, errorResponseBody, requireAbsensiContext } from "@/lib/absensi/server";
import type { AbsensiAdminData } from "@/types/absensi";

export const dynamic = "force-dynamic";

const MAX_RANGE_DAYS = 62;

export async function GET(request: NextRequest) {
  try {
    const { supabase } = await requireAbsensiContext();
    const today = jakartaDate(new Date());
    const params = request.nextUrl.searchParams;
    const from = params.get("from") || today;
    const to = params.get("to") || from;
    if (!DATE_PATTERN.test(from) || !DATE_PATTERN.test(to) || from > to) {
      throw new AbsensiError("Rentang tanggal tidak valid.", 400);
    }
    if (addDays(from, MAX_RANGE_DAYS) < to) throw new AbsensiError("Rentang tanggal maksimal 2 bulan.", 400);
    const data = await loadAdminData(supabase, from, to, today);
    return NextResponse.json<AbsensiAdminData>(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
