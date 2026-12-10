import { NextRequest, NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/auth/session";
import {
  DAY_LABELS,
  angkatanToSemester,
  findScheduleConflicts,
  isConditionalSemester,
  formatTimeRange,
  normalizeTime,
  parsePeriodKey,
  type ConflictKind,
} from "@/lib/akademik/schedule";
import {
  AkademikError,
  errorResponseBody,
  requireJadwalContext,
  toAkademikError,
  type AkademikContext,
} from "@/lib/akademik/server";
import type { CourseSchedule, DayOfWeek, ScheduleInput } from "@/types/akademik";

export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type JadwalMutation =
  | { action: "save_schedule"; id?: string; data: unknown; allowConflict?: boolean }
  | { action: "delete_schedule"; id: string };

const CONFLICT_LABEL: Record<ConflictKind, string> = {
  kelas: "Kelas ini sudah ada sesi",
  ruang: "Ruang sudah dipakai kelas lain",
  dosen: "Dosen sudah mengajar kelas lain",
};

function optionalUuid(value: unknown, label: string): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
    throw new AkademikError(`${label} tidak valid.`, 400);
  }
  return value;
}

function requiredUuid(value: unknown, label: string): string {
  const id = optionalUuid(value, label);
  if (!id) throw new AkademikError(`${label} wajib dipilih.`, 400);
  return id;
}

function parseScheduleInput(raw: unknown): ScheduleInput {
  if (!raw || typeof raw !== "object") throw new AkademikError("Data sesi tidak valid.", 400);
  const data = raw as Record<string, unknown>;
  const period = typeof data.academic_period === "string" ? data.academic_period : "";
  if (!parsePeriodKey(period)) throw new AkademikError("Periode akademik tidak valid.", 400);
  const day = Number(data.day_of_week);
  if (!Number.isInteger(day) || day < 1 || day > 7) throw new AkademikError("Hari tidak valid.", 400);
  const start = normalizeTime(String(data.start_time ?? ""));
  const end = normalizeTime(String(data.end_time ?? ""));
  if (!start || !end) throw new AkademikError("Jam mulai dan selesai wajib berformat HH:MM.", 400);
  if (start >= end) throw new AkademikError("Jam selesai harus setelah jam mulai.", 400);
  return {
    academic_period: period,
    class_id: requiredUuid(data.class_id, "Kelas"),
    course_id: requiredUuid(data.course_id, "Mata kuliah"),
    lecturer_id: optionalUuid(data.lecturer_id, "Dosen"),
    room_id: optionalUuid(data.room_id, "Ruang"),
    day_of_week: day as DayOfWeek,
    start_time: start,
    end_time: end,
  };
}

async function assertNoConflict(
  { supabase }: AkademikContext,
  input: ScheduleInput,
  id: string | undefined,
  allowConflict: boolean
): Promise<void> {
  const res = await supabase
    .from("course_schedules")
    .select("id, class_id, lecturer_id, room_id, day_of_week, start_time, end_time")
    .eq("academic_period", input.academic_period)
    .eq("day_of_week", input.day_of_week);
  if (res.error) throw toAkademikError(res.error);
  const sameDay = ((res.data || []) as Pick<
    CourseSchedule,
    "id" | "class_id" | "lecturer_id" | "room_id" | "day_of_week" | "start_time" | "end_time"
  >[]).map((s) => ({ ...s, start_time: s.start_time.slice(0, 5), end_time: s.end_time.slice(0, 5) }));

  const conflicts = findScheduleConflicts({ ...input, id }, sameDay);
  if (conflicts.length === 0) return;

  const classRes = await supabase.from("academic_classes").select("angkatan_year").eq("id", input.class_id).maybeSingle();
  if (classRes.error) throw toAkademikError(classRes.error);
  const conditional = isConditionalSemester(
    classRes.data ? angkatanToSemester(input.academic_period, String(classRes.data.angkatan_year)) : null
  );
  const isHard = (kind: ConflictKind) => kind === "kelas" && !conditional;
  const blocking = conflicts.filter((c) => isHard(c.kind) || !allowConflict);
  if (blocking.length === 0) return;

  const first = blocking[0];
  const when = `${DAY_LABELS[input.day_of_week]} ${formatTimeRange(first.other.start_time, first.other.end_time)}`;
  const canOverride = blocking.every((c) => !isHard(c.kind));
  throw new AkademikError(`${CONFLICT_LABEL[first.kind]} pada ${when}.`, 409, canOverride);
}

export async function POST(request: NextRequest) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.error }, { status: 403 });
  }

  try {
    const ctx = await requireJadwalContext();
    const body = (await request.json()) as JadwalMutation;

    if (body.action === "save_schedule") {
      const id = body.id ? requiredUuid(body.id, "Sesi") : undefined;
      const input = parseScheduleInput(body.data);
      await assertNoConflict(ctx, input, id, body.allowConflict === true);
      const payload = { ...input, updated_at: new Date().toISOString() };
      const res = id
        ? await ctx.supabase.from("course_schedules").update(payload).eq("id", id).select("id")
        : await ctx.supabase.from("course_schedules").insert(payload).select("id");
      if (res.error) throw toAkademikError(res.error);
      if (id && (res.data || []).length === 0) throw new AkademikError("Sesi tidak ditemukan.", 404);
      return NextResponse.json({ message: id ? "Sesi kuliah diperbarui." : "Sesi kuliah ditambahkan." });
    }

    if (body.action === "delete_schedule") {
      const id = requiredUuid(body.id, "Sesi");
      const res = await ctx.supabase.from("course_schedules").delete().eq("id", id).select("id");
      if (res.error) throw toAkademikError(res.error);
      if ((res.data || []).length === 0) throw new AkademikError("Sesi tidak ditemukan.", 404);
      return NextResponse.json({ message: "Sesi kuliah dihapus." });
    }

    throw new AkademikError("Aksi jadwal tidak dikenal.", 400);
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
