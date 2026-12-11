import type { SupabaseClient } from "@supabase/supabase-js";
import { getCurrentPeriodKey } from "@/lib/akademik/schedule";
import { toAbsensiError } from "@/lib/absensi/server";
import { weekdayOf } from "@/lib/absensi/rekap";
import type { AbsenJadwal } from "@/types/absensi";

/** Satu kelas yang diajar dosen, dari Jadwal Kuliah periode berjalan. */
export interface JadwalDosen extends AbsenJadwal {
  lecturer_id: string;
  /** 1 = Senin … 7 = Minggu, sama dengan Jadwal Kuliah. */
  day_of_week: number;
}

const JADWAL_SELECT =
  "lecturer_id, day_of_week, start_time, end_time, course:courses(name), room:rooms(code, name, building:buildings(zone))";

type One<T> = T | T[] | null;
interface RawJadwal {
  lecturer_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  course: One<{ name: string }>;
  room: One<{ code: string | null; name: string | null; building: One<{ zone: string | null }> }>;
}

const first = <T,>(value: One<T>): T | null => (Array.isArray(value) ? (value[0] ?? null) : value);

/** Hari Jadwal Kuliah (1 = Senin … 7 = Minggu) untuk tanggal "YYYY-MM-DD". */
export const jadwalDayOf = (date: string) => weekdayOf(date) || 7;

function toJadwal(raw: RawJadwal): JadwalDosen {
  const room = first(raw.room);
  return {
    lecturer_id: raw.lecturer_id,
    day_of_week: raw.day_of_week,
    start: raw.start_time.slice(0, 5),
    end: raw.end_time.slice(0, 5),
    course_name: first(raw.course)?.name ?? "Mata kuliah",
    room: room?.code || room?.name || null,
    kampus: first(room?.building ?? null)?.zone ?? null,
  };
}

/** Jadwal mengajar periode berjalan; bisa dipersempit ke satu dosen dan/atau satu hari. */
export async function loadJadwalMengajar(
  supabase: SupabaseClient,
  filter: { lecturerId?: string; day?: number; now?: Date } = {}
): Promise<JadwalDosen[]> {
  let query = supabase
    .from("course_schedules")
    .select(JADWAL_SELECT)
    .eq("academic_period", getCurrentPeriodKey(filter.now))
    .not("lecturer_id", "is", null);
  if (filter.lecturerId) query = query.eq("lecturer_id", filter.lecturerId);
  if (filter.day) query = query.eq("day_of_week", filter.day);
  const res = await query.order("start_time");
  if (res.error) throw toAbsensiError(res.error);
  return ((res.data || []) as unknown as RawJadwal[]).map(toJadwal);
}
