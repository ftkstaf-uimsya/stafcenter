import type { ProdiCode } from "@/types/sarpras";

/** 1 = Senin … 7 = Minggu, mengikuti urutan hari pada jadwal SIAKAD. */
export type DayOfWeek = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type SemesterTerm = "GANJIL" | "GENAP";

export interface CourseSchedule {
  id: string;
  academic_period: string;
  class_id: string;
  course_id: string;
  lecturer_id: string | null;
  room_id: string | null;
  day_of_week: DayOfWeek;
  start_time: string;
  end_time: string;
  created_at: string;
}

export interface JadwalData {
  periods: string[];
  activePeriod: string;
  schedules: CourseSchedule[];
}

export interface ScheduleInput {
  academic_period: string;
  class_id: string;
  course_id: string;
  lecturer_id: string | null;
  room_id: string | null;
  day_of_week: DayOfWeek;
  start_time: string;
  end_time: string;
}

/** Satu baris Excel yang sudah dinormalisasi, sebelum dicocokkan ke Data Master. */
export interface ScheduleImportRow {
  rowNumber: number;
  prodi: ProdiCode;
  semester: number;
  classSection: string;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  courseName: string;
  sks: number;
  lecturerName: string | null;
  roomCode: string | null;
}

export interface ScheduleImportIssue {
  rowNumber: number;
  message: string;
}

export interface ScheduleImportSummary {
  period: string;
  totalRows: number;
  sessions: number;
  newClasses: string[];
  newCourses: number;
  newLecturers: string[];
  newRooms: string[];
  errors: ScheduleImportIssue[];
  warnings: ScheduleImportIssue[];
}
