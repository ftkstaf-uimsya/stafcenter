import type { SupabaseClient } from "@supabase/supabase-js";
import {
  classKeyOf,
  courseKeyOf,
  lecturerKeyOf,
  roomKeyOf,
  type ExistingMasters,
  type PlannedSession,
} from "@/lib/akademik/import-plan";
import { buildClassCode, roomBuildingCode } from "@/lib/akademik/schedule";
import { AkademikError, toAkademikError } from "@/lib/akademik/server";
import { PRODI_LABELS } from "@/lib/supabase/seed-data";
import type { ProdiCode } from "@/types/sarpras";

interface ClassRow {
  id: string;
  prodi: string;
  angkatan_year: string;
  class_section: string;
}
interface CourseRow {
  id: string;
  prodi: string;
  semester: number;
  name: string;
  sks: number;
}
interface NamedRow {
  id: string;
  full_name: string;
}
interface RoomRow {
  id: string;
  code: string;
}
interface UnitRow {
  id: string;
  code: string;
}
interface BuildingRow {
  id: string;
  code: string;
}

interface MasterSnapshot {
  classes: Map<string, string>;
  courses: Map<string, { id: string; sks: number }>;
  lecturers: Map<string, string>;
  rooms: Map<string, string>;
  units: Map<string, string>;
  buildings: Map<string, string>;
}

function check<T>(res: { data: T | null; error: { message?: string; code?: string } | null }): T {
  if (res.error) throw toAkademikError(res.error);
  return res.data as T;
}

export async function loadMasterSnapshot(supabase: SupabaseClient): Promise<MasterSnapshot> {
  const [classes, courses, lecturers, rooms, units, buildings] = await Promise.all([
    supabase.from("academic_classes").select("id, prodi, angkatan_year, class_section"),
    supabase.from("courses").select("id, prodi, semester, name, sks"),
    supabase.from("lecturers").select("id, full_name"),
    supabase.from("rooms").select("id, code"),
    supabase.from("campus_units").select("id, code"),
    supabase.from("buildings").select("id, code"),
  ]);
  return {
    classes: new Map(
      check<ClassRow[]>(classes).map((c) => [classKeyOf(c.prodi, c.angkatan_year, c.class_section), c.id])
    ),
    courses: new Map(
      check<CourseRow[]>(courses).map((c) => [courseKeyOf(c.prodi, c.semester, c.name), { id: c.id, sks: c.sks }])
    ),
    lecturers: new Map(check<NamedRow[]>(lecturers).map((l) => [lecturerKeyOf(l.full_name), l.id])),
    rooms: new Map(check<RoomRow[]>(rooms).map((r) => [roomKeyOf(r.code), r.id])),
    units: new Map(check<UnitRow[]>(units).map((u) => [u.code.toUpperCase(), u.id])),
    buildings: new Map(check<BuildingRow[]>(buildings).map((b) => [b.code.toUpperCase(), b.id])),
  };
}

export function toExistingMasters(snapshot: MasterSnapshot): ExistingMasters {
  return {
    classKeys: new Set(snapshot.classes.keys()),
    courseKeys: new Map([...snapshot.courses].map(([key, value]) => [key, value.sks])),
    lecturerKeys: new Set(snapshot.lecturers.keys()),
    roomKeys: new Set(snapshot.rooms.keys()),
  };
}

function mostFrequentProdi(sessions: PlannedSession[]): ProdiCode {
  const counts = new Map<ProdiCode, number>();
  for (const s of sessions) counts.set(s.prodi, (counts.get(s.prodi) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

/**
 * Melengkapi Data Master yang belum ada, lalu mengganti seluruh jadwal periode secara atomik.
 * Master dibuat dengan upsert ignoreDuplicates sehingga impor ulang aman (idempoten).
 */
export async function commitScheduleImport(
  supabase: SupabaseClient,
  period: string,
  sessions: PlannedSession[]
): Promise<number> {
  let snapshot = await loadMasterSnapshot(supabase);
  const unitId = (prodi: ProdiCode) => snapshot.units.get(prodi) ?? null;

  const missingRooms = new Map<string, string>();
  const missingLecturers = new Map<string, PlannedSession[]>();
  const missingCourses = new Map<string, PlannedSession>();
  const missingClasses = new Map<string, PlannedSession>();
  for (const s of sessions) {
    if (s.roomKey && s.roomCode && !snapshot.rooms.has(s.roomKey)) missingRooms.set(s.roomKey, s.roomCode);
    if (s.lecturerKey && !snapshot.lecturers.has(s.lecturerKey)) {
      missingLecturers.set(s.lecturerKey, [...(missingLecturers.get(s.lecturerKey) ?? []), s]);
    }
    if (!snapshot.courses.has(s.courseKey)) missingCourses.set(s.courseKey, s);
    if (!snapshot.classes.has(s.classKey)) missingClasses.set(s.classKey, s);
  }

  if (missingRooms.size > 0) {
    const roomRows = [...missingRooms.values()].map((code) => {
      const buildingId = snapshot.buildings.get(roomBuildingCode(code));
      if (!buildingId) {
        throw new AkademikError(
          "Gedung KAMPUS-1/KAMPUS-2 belum ada. Jalankan migrasi supabase/migrations/015_jadwal_kuliah.sql.",
          503
        );
      }
      return {
        code,
        name: `Ruang ${code}`,
        building_id: buildingId,
        category: /^LAB/i.test(code) ? "Laboratorium" : "Ruang Kelas",
        pic_name: "-",
        status: "Tersedia",
      };
    });
    check(await supabase.from("rooms").upsert(roomRows, { onConflict: "code", ignoreDuplicates: true }));
  }

  if (missingLecturers.size > 0) {
    const lecturerRows = [...missingLecturers.values()].map((list) => {
      const prodi = mostFrequentProdi(list);
      return {
        full_name: list[0].lecturerName,
        homebase_prodi: PRODI_LABELS[prodi],
        unit_id: unitId(prodi),
        is_active: true,
      };
    });
    check(
      await supabase.from("lecturers").upsert(lecturerRows, { onConflict: "full_name", ignoreDuplicates: true })
    );
  }

  if (missingCourses.size > 0) {
    const courseRows = [...missingCourses.values()].map((s) => ({
      name: s.courseName,
      prodi: PRODI_LABELS[s.prodi],
      unit_id: unitId(s.prodi),
      semester: s.semester,
      sks: s.sks,
      is_active: true,
    }));
    check(
      await supabase
        .from("courses")
        .upsert(courseRows, { onConflict: "prodi,semester,name", ignoreDuplicates: true })
    );
  }

  if (missingClasses.size > 0) {
    const classRows = [...missingClasses.values()].map((s) => ({
      class_code: buildClassCode(s.prodi, s.angkatanYear, s.classSection),
      prodi: s.prodi,
      unit_id: unitId(s.prodi),
      angkatan_year: s.angkatanYear,
      class_section: s.classSection,
      dpm_name: "-",
      is_active: true,
    }));
    check(
      await supabase
        .from("academic_classes")
        .upsert(classRows, { onConflict: "prodi,angkatan_year,class_section", ignoreDuplicates: true })
    );
  }

  snapshot = await loadMasterSnapshot(supabase);

  const scheduleRows = sessions.map((s) => {
    const classId = snapshot.classes.get(s.classKey);
    const course = snapshot.courses.get(s.courseKey);
    if (!classId || !course) {
      throw new AkademikError(
        `Kelas atau mata kuliah untuk ${s.prodi}-${s.semester}${s.classSection} (${s.courseName}) gagal dibuat.`,
        500
      );
    }
    return {
      class_id: classId,
      course_id: course.id,
      lecturer_id: s.lecturerKey ? (snapshot.lecturers.get(s.lecturerKey) ?? null) : null,
      room_id: s.roomKey ? (snapshot.rooms.get(s.roomKey) ?? null) : null,
      day_of_week: s.dayOfWeek,
      start_time: s.startTime,
      end_time: s.endTime,
    };
  });

  const res = await supabase.rpc("replace_course_schedules", { p_period: period, p_rows: scheduleRows });
  if (res.error) throw toAkademikError(res.error);
  return Number(res.data ?? scheduleRows.length);
}
