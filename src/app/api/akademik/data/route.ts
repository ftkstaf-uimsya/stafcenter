import { NextRequest, NextResponse } from "next/server";
import { getCurrentPeriodKey, parsePeriodKey } from "@/lib/akademik/schedule";
import { errorResponseBody, requireJadwalContext, toAkademikError } from "@/lib/akademik/server";
import type { CourseSchedule, JadwalData } from "@/types/akademik";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { supabase } = await requireJadwalContext();

    const periodsRes = await supabase.from("course_schedules").select("academic_period");
    if (periodsRes.error) throw toAkademikError(periodsRes.error);
    const stored = new Set(
      ((periodsRes.data || []) as { academic_period: string }[]).map((r) => r.academic_period)
    );
    const current = getCurrentPeriodKey();
    const periods = [...new Set([current, ...stored])].sort().reverse();

    const requested = request.nextUrl.searchParams.get("period") || "";
    const activePeriod = parsePeriodKey(requested)
      ? requested
      : stored.has(current) || stored.size === 0
        ? current
        : periods.find((p) => stored.has(p)) || current;

    const schedulesRes = await supabase
      .from("course_schedules")
      .select("id, academic_period, class_id, course_id, lecturer_id, room_id, day_of_week, start_time, end_time, created_at")
      .eq("academic_period", activePeriod)
      .order("day_of_week")
      .order("start_time");
    if (schedulesRes.error) throw toAkademikError(schedulesRes.error);

    const schedules = ((schedulesRes.data || []) as CourseSchedule[]).map((s) => ({
      ...s,
      start_time: s.start_time.slice(0, 5),
      end_time: s.end_time.slice(0, 5),
    }));

    const payload: JadwalData = {
      periods: periods.includes(activePeriod) ? periods : [activePeriod, ...periods],
      activePeriod,
      schedules,
    };
    return NextResponse.json(payload, { status: 200 });
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
