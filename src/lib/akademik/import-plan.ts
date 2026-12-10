import {
  buildClassCode,
  DAY_LABELS,
  findScheduleConflicts,
  isConditionalSemester,
  isTeamTeachingName,
  normalizeCourseName,
  normalizeLecturerName,
  normalizeRoomCode,
  semesterToAngkatan,
  type ScheduleSlot,
} from "@/lib/akademik/schedule";
import type {
  DayOfWeek,
  ScheduleImportIssue,
  ScheduleImportRow,
  ScheduleImportSummary,
} from "@/types/akademik";
import type { ProdiCode } from "@/types/sarpras";

/** Sesi hasil impor yang sudah digabung dan diberi kunci alami Data Master. */
export interface PlannedSession {
  rowNumbers: number[];
  prodi: ProdiCode;
  semester: number;
  angkatanYear: string;
  classSection: string;
  classKey: string;
  courseKey: string;
  courseName: string;
  sks: number;
  lecturerName: string | null;
  lecturerKey: string | null;
  roomCode: string | null;
  roomKey: string | null;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
}

export interface ExistingMasters {
  classKeys: Set<string>;
  courseKeys: Map<string, number>;
  lecturerKeys: Set<string>;
  roomKeys: Set<string>;
}

export interface ScheduleImportPlan {
  sessions: PlannedSession[];
  summary: ScheduleImportSummary;
}

export const classKeyOf = (prodi: string, angkatanYear: string, section: string) =>
  `${prodi}|${angkatanYear}|${section}`.toUpperCase();

export const courseKeyOf = (prodiLabel: string, semester: number, name: string) =>
  `${prodiLabel}|${semester}|${normalizeCourseName(name)}`.toUpperCase();

export const lecturerKeyOf = (name: string) => normalizeLecturerName(name).toUpperCase();

/** Kode ruang dibandingkan tanpa spasi dan tanda hubung agar "1 - SM5" = "1-SM5". */
export const roomKeyOf = (code: string) => code.toUpperCase().replace(/[\s-]/g, "");

function sameSessionContent(a: PlannedSession, b: PlannedSession): boolean {
  return (
    a.classKey === b.classKey &&
    a.dayOfWeek === b.dayOfWeek &&
    a.courseKey === b.courseKey &&
    a.lecturerKey === b.lecturerKey &&
    a.roomKey === b.roomKey
  );
}

/** Slot 40 menit berurutan untuk kelas, makul, dosen, dan ruang yang sama digabung jadi satu sesi. */
export function mergeConsecutiveSessions(sessions: PlannedSession[]): PlannedSession[] {
  const sorted = [...sessions].sort(
    (a, b) =>
      a.classKey.localeCompare(b.classKey) ||
      a.dayOfWeek - b.dayOfWeek ||
      a.startTime.localeCompare(b.startTime)
  );
  const merged: PlannedSession[] = [];
  for (const session of sorted) {
    const previous = merged[merged.length - 1];
    if (previous && sameSessionContent(previous, session) && previous.endTime === session.startTime) {
      previous.endTime = session.endTime;
      previous.rowNumbers.push(...session.rowNumbers);
    } else {
      merged.push({ ...session, rowNumbers: [...session.rowNumbers] });
    }
  }
  return merged;
}

export function planScheduleImport(
  period: string,
  rows: ScheduleImportRow[],
  parseErrors: ScheduleImportIssue[],
  prodiLabels: Record<ProdiCode, string>,
  existing: ExistingMasters
): ScheduleImportPlan {
  const errors: ScheduleImportIssue[] = [...parseErrors];
  const warnings: ScheduleImportIssue[] = [];
  const slots: PlannedSession[] = [];

  for (const row of rows) {
    const angkatanYear = semesterToAngkatan(period, row.semester);
    if (!angkatanYear) {
      errors.push({
        rowNumber: row.rowNumber,
        message: `Semester ${row.semester} tidak sesuai dengan periode yang dipilih (ganjil/genap).`,
      });
      continue;
    }
    const isTeam = !row.lecturerName || isTeamTeachingName(row.lecturerName);
    const lecturerName = isTeam || !row.lecturerName ? null : normalizeLecturerName(row.lecturerName);
    const roomCode = row.roomCode ? normalizeRoomCode(row.roomCode) : null;
    slots.push({
      rowNumbers: [row.rowNumber],
      prodi: row.prodi,
      semester: row.semester,
      angkatanYear,
      classSection: row.classSection,
      classKey: classKeyOf(row.prodi, angkatanYear, row.classSection),
      courseKey: courseKeyOf(prodiLabels[row.prodi], row.semester, row.courseName),
      courseName: normalizeCourseName(row.courseName),
      sks: row.sks,
      lecturerName,
      lecturerKey: lecturerName ? lecturerKeyOf(lecturerName) : null,
      roomCode,
      roomKey: roomCode ? roomKeyOf(roomCode) : null,
      dayOfWeek: row.dayOfWeek,
      startTime: row.startTime,
      endTime: row.endTime,
    });
  }

  const sessions = mergeConsecutiveSessions(slots);

  const courseSks = new Map<string, { sks: number; rowNumber: number }>();
  for (const session of sessions) {
    const known = courseSks.get(session.courseKey) ?? null;
    const existingSks = existing.courseKeys.get(session.courseKey);
    if (known && known.sks !== session.sks) {
      errors.push({
        rowNumber: session.rowNumbers[0],
        message: `SKS ${session.courseName} (${session.prodi} semester ${session.semester}) berbeda dengan baris ${known.rowNumber}.`,
      });
    } else if (!known) {
      courseSks.set(session.courseKey, { sks: session.sks, rowNumber: session.rowNumbers[0] });
      if (existingSks !== undefined && existingSks !== session.sks) {
        warnings.push({
          rowNumber: session.rowNumbers[0],
          message: `SKS ${session.courseName} di Data Master ${existingSks}, di Excel ${session.sks}. Nilai Data Master yang dipakai.`,
        });
      }
    }
  }

  // Kunci alami dipakai sebagai id sementara agar deteksi bentrok bisa jalan sebelum data tersimpan.
  const slotsForConflict = sessions.map((session, index) => ({
    id: String(index),
    class_id: session.classKey,
    lecturer_id: session.lecturerKey,
    room_id: session.roomKey,
    day_of_week: session.dayOfWeek,
    start_time: session.startTime,
    end_time: session.endTime,
  })) satisfies ScheduleSlot[];

  slotsForConflict.forEach((slot, index) => {
    const later = slotsForConflict.slice(index + 1);
    for (const conflict of findScheduleConflicts(slot, later)) {
      const a = sessions[index];
      const b = sessions[Number(conflict.other.id)];
      const where = `${DAY_LABELS[a.dayOfWeek]} ${a.startTime}`;
      const issue = {
        rowNumber: b.rowNumbers[0],
        message:
          conflict.kind === "kelas"
            ? `Kelas ${a.prodi}-${a.semester}${a.classSection} punya dua sesi beririsan (${where}), lihat juga baris ${a.rowNumbers[0]}.${isConditionalSemester(a.semester) ? " Kelas kondisional, tetap diimpor." : ""}`
            : conflict.kind === "ruang"
              ? `Ruang ${a.roomCode} dipakai bersamaan oleh ${a.prodi}-${a.semester}${a.classSection} dan ${b.prodi}-${b.semester}${b.classSection} (${where}).`
              : `Dosen ${a.lecturerName} mengajar dua kelas bersamaan (${where}).`,
      };
      // Bentrok kelas salah data, kecuali kelas kondisional (semester akhir); bentrok ruang/dosen bisa disengaja.
      const blocking = conflict.kind === "kelas" && !isConditionalSemester(a.semester);
      (blocking ? errors : warnings).push(issue);
    }
  });

  const uniqueBy = <T,>(items: T[], key: (item: T) => string | null) => {
    const seen = new Map<string, T>();
    for (const item of items) {
      const k = key(item);
      if (k && !seen.has(k)) seen.set(k, item);
    }
    return [...seen.values()];
  };

  const newClasses = uniqueBy(sessions, (s) => (existing.classKeys.has(s.classKey) ? null : s.classKey)).map(
    (s) => buildClassCode(s.prodi, s.angkatanYear, s.classSection)
  );
  const newCourses = uniqueBy(sessions, (s) => (existing.courseKeys.has(s.courseKey) ? null : s.courseKey)).length;
  const newLecturers = uniqueBy(sessions, (s) =>
    s.lecturerKey && !existing.lecturerKeys.has(s.lecturerKey) ? s.lecturerKey : null
  ).map((s) => s.lecturerName ?? "");
  const newRooms = uniqueBy(sessions, (s) =>
    s.roomKey && !existing.roomKeys.has(s.roomKey) ? s.roomKey : null
  ).map((s) => s.roomCode ?? "");

  errors.sort((a, b) => a.rowNumber - b.rowNumber);
  warnings.sort((a, b) => a.rowNumber - b.rowNumber);

  return {
    sessions,
    summary: {
      period,
      totalRows: rows.length + parseErrors.length,
      sessions: sessions.length,
      newClasses: newClasses.sort(),
      newCourses,
      newLecturers: newLecturers.sort(),
      newRooms: newRooms.sort(),
      errors,
      warnings,
    },
  };
}
