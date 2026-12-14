import {
  angkatanToSemester,
  buildSemesterClassLabel,
  isConditionalSemester,
  TEAM_TEACHING_LABEL,
} from "@/lib/akademik/schedule";
import { buildScheduleSearchText } from "@/lib/akademik/search";
import type { CourseSchedule } from "@/types/akademik";
import type { AcademicClass, Course, Lecturer, ProdiCode, Room } from "@/types/sarpras";

/** Sesi jadwal yang sudah digabung dengan Data Master untuk ditampilkan. */
export interface ScheduleRow {
  schedule: CourseSchedule;
  course: Course | null;
  academicClass: AcademicClass | null;
  lecturer: Lecturer | null;
  room: Room | null;
  semester: number | null;
  /** Kelas semester akhir: sesi beririsan diperbolehkan. */
  isConditional: boolean;
  /** Label versi SIAKAD, contoh MPI-1A. */
  classLabel: string;
  lecturerLabel: string;
  roomLabel: string;
  courseLabel: string;
  /** Teks padat untuk pencarian, lihat lib/akademik/search. */
  searchText: string;
}

interface MasterLists {
  courses: Course[];
  academicClasses: AcademicClass[];
  lecturers: Lecturer[];
  rooms: Room[];
}

export function buildScheduleRows(
  period: string,
  schedules: CourseSchedule[],
  masters: MasterLists
): ScheduleRow[] {
  const byId = <T extends { id: string }>(items: T[]) => new Map(items.map((item) => [item.id, item]));
  const courses = byId(masters.courses);
  const classes = byId(masters.academicClasses);
  const lecturers = byId(masters.lecturers);
  const rooms = byId(masters.rooms);

  return schedules.map((schedule): ScheduleRow => {
    const academicClass = classes.get(schedule.class_id) ?? null;
    const course = courses.get(schedule.course_id) ?? null;
    const lecturer = schedule.lecturer_id ? (lecturers.get(schedule.lecturer_id) ?? null) : null;
    const room = schedule.room_id ? (rooms.get(schedule.room_id) ?? null) : null;
    const semester = academicClass ? angkatanToSemester(period, academicClass.angkatan_year) : null;
    const row: Omit<ScheduleRow, "searchText"> = {
      schedule,
      course,
      academicClass,
      lecturer,
      room,
      semester,
      isConditional: isConditionalSemester(semester),
      classLabel: academicClass
        ? buildSemesterClassLabel(academicClass.prodi, semester, academicClass.class_section)
        : "-",
      lecturerLabel: lecturer?.full_name ?? (schedule.lecturer_id ? "-" : TEAM_TEACHING_LABEL),
      roomLabel: room?.code ?? "Belum ada ruang",
      courseLabel: course?.name ?? "-",
    };
    return { ...row, searchText: buildScheduleSearchText(row) };
  });
}

export interface ShownClass {
  classId: string;
  classLabel: string;
  sessionCount: number;
  isConditional: boolean;
}

export interface ShownClassGroup {
  prodi: ProdiCode;
  classes: ShownClass[];
}

/** Kelas yang muncul di baris sesi yang sedang tampil, dikelompokkan per prodi. */
export function summarizeShownClasses(rows: ScheduleRow[]): ShownClassGroup[] {
  const byClass = new Map<string, ShownClass & { prodi: ProdiCode }>();
  for (const row of rows) {
    const cls = row.academicClass;
    if (!cls) continue;
    const entry = byClass.get(cls.id);
    if (entry) entry.sessionCount += 1;
    else {
      byClass.set(cls.id, {
        classId: cls.id,
        classLabel: row.classLabel,
        sessionCount: 1,
        isConditional: row.isConditional,
        prodi: cls.prodi,
      });
    }
  }
  const groups = new Map<ProdiCode, ShownClass[]>();
  for (const { prodi, ...shown } of byClass.values()) {
    groups.set(prodi, [...(groups.get(prodi) ?? []), shown]);
  }
  return [...groups]
    .map(([prodi, classes]) => ({
      prodi,
      classes: classes.sort((a, b) => a.classLabel.localeCompare(b.classLabel, "id", { numeric: true })),
    }))
    .sort((a, b) => a.prodi.localeCompare(b.prodi));
}

export function sortByDayAndTime(rows: ScheduleRow[]): ScheduleRow[] {
  return [...rows].sort(
    (a, b) =>
      a.schedule.day_of_week - b.schedule.day_of_week ||
      a.schedule.start_time.localeCompare(b.schedule.start_time) ||
      a.classLabel.localeCompare(b.classLabel)
  );
}
