import type { DayOfWeek, SemesterTerm } from "@/types/akademik";

export const DAY_ORDER: DayOfWeek[] = [1, 2, 3, 4, 5, 6, 7];

export const DAY_LABELS: Record<DayOfWeek, string> = {
  1: "Senin",
  2: "Selasa",
  3: "Rabu",
  4: "Kamis",
  5: "Jumat",
  6: "Sabtu",
  7: "Minggu",
};

const DAY_BY_NAME: Record<string, DayOfWeek> = {
  SENIN: 1,
  SELASA: 2,
  RABU: 3,
  KAMIS: 4,
  JUMAT: 5,
  SABTU: 6,
  MINGGU: 7,
  AHAD: 7,
};

export function parseDayName(input: string): DayOfWeek | null {
  const key = input.toUpperCase().replace(/[^A-Z]/g, "");
  return DAY_BY_NAME[key] ?? null;
}

/** Menerima "8:00", "08.00", "08:00:00" → "08:00"; selain itu null. */
export function normalizeTime(input: string): string | null {
  const match = input.trim().match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function timeToMinutes(time: string): number {
  const [h, m] = time.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
}

export function formatTimeRange(start: string, end: string): string {
  return `${start.slice(0, 5)}–${end.slice(0, 5)}`;
}

export function rangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  return (
    timeToMinutes(aStart) < timeToMinutes(bEnd) &&
    timeToMinutes(bStart) < timeToMinutes(aEnd)
  );
}

// ---------------------------------------------------------------------------
// Periode akademik: kunci "2026/2027-GANJIL". Ganjil berjalan Agustus–Januari.
// ---------------------------------------------------------------------------

const PERIOD_PATTERN = /^(\d{4})\/(\d{4})-(GANJIL|GENAP)$/;

export function buildPeriodKey(startYear: number, term: SemesterTerm): string {
  return `${startYear}/${startYear + 1}-${term}`;
}

export function parsePeriodKey(
  key: string
): { startYear: number; term: SemesterTerm } | null {
  const match = key.match(PERIOD_PATTERN);
  if (!match || Number(match[2]) !== Number(match[1]) + 1) return null;
  return { startYear: Number(match[1]), term: match[3] as SemesterTerm };
}

export function formatPeriodLabel(key: string): string {
  const parsed = parsePeriodKey(key);
  if (!parsed) return key;
  const term = parsed.term === "GANJIL" ? "Ganjil" : "Genap";
  return `Semester ${term} ${parsed.startYear}/${parsed.startYear + 1}`;
}

export function getCurrentPeriodKey(now: Date = new Date()): string {
  const { year, month } = getJakartaDateParts(now);
  if (month >= 8) return buildPeriodKey(year, "GANJIL");
  if (month === 1) return buildPeriodKey(year - 1, "GANJIL");
  return buildPeriodKey(year - 1, "GENAP");
}

/** Semester 1 pada Ganjil 2026/2027 → angkatan "26"; semester 3 → "25". */
export function semesterToAngkatan(periodKey: string, semester: number): string | null {
  const parsed = parsePeriodKey(periodKey);
  if (!parsed || semester < 1 || semester > 14) return null;
  const isOdd = semester % 2 === 1;
  if (isOdd !== (parsed.term === "GANJIL")) return null;
  const year = parsed.startYear - Math.floor((semester - 1) / 2);
  return String(year).slice(-2);
}

export function angkatanToSemester(periodKey: string, angkatanYear: string): number | null {
  const parsed = parsePeriodKey(periodKey);
  const yy = Number(angkatanYear);
  if (!parsed || !Number.isInteger(yy)) return null;
  const century = Math.floor(parsed.startYear / 100) * 100;
  const yearsIn = parsed.startYear - (century + yy);
  if (yearsIn < 0) return null;
  return yearsIn * 2 + (parsed.term === "GANJIL" ? 1 : 2);
}

// ---------------------------------------------------------------------------
// Waktu harian WIB
// ---------------------------------------------------------------------------

function getJakartaDateParts(now: Date): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const pick = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: pick("year"), month: pick("month") };
}

/** Tanggal kalender WIB, format YYYY-MM-DD. */
export function getJakartaDateString(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Tambah menit ke HH:MM, dibatasi 23:59 agar tetap di hari yang sama. */
export function addMinutesToTime(time: string, minutes: number): string {
  const total = Math.min(timeToMinutes(time) + minutes, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function getJakartaDayAndTime(now: Date = new Date()): {
  day: DayOfWeek;
  time: string;
} {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  const dayIndex: Record<string, DayOfWeek> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };
  return { day: dayIndex[weekday] ?? 1, time: `${hour}:${minute}` };
}

// ---------------------------------------------------------------------------
// Normalisasi teks dari SIAKAD
// ---------------------------------------------------------------------------

export const TEAM_TEACHING_LABEL = "Tim Prodi";

/** "TEAM PRODI TBIN" / "PRODI MPI S1" bukan dosen perorangan → disimpan tanpa dosen. */
export function isTeamTeachingName(name: string): boolean {
  return /^(TEAM|TIM)\s+PRODI\b|^PRODI\s+[A-Z]+/i.test(name.trim());
}

/** Merapikan tanda baca nama bergelar tanpa mengubah ejaan nama. */
export function normalizeLecturerName(name: string): string {
  return name
    .replace(/\s+/g, " ")
    .replace(/\.(\s*\.)+/g, ".")
    .replace(/,(\s*,)+/g, ",")
    .replace(/\s+,/g, ",")
    .replace(/,(?=\S)/g, ", ")
    .replace(/^DR\.\s*/, "Dr. ")
    .replace(/^DRS\.\s*/, "Drs. ")
    .trim();
}

/** "1 - SM5" → "1-SM5"; spasi ganda dirapikan. */
export function normalizeRoomCode(code: string): string {
  return code.replace(/\s+/g, " ").replace(/\s*-\s*/g, "-").trim();
}

export const DEFAULT_ROOM_BUILDING_CODE = "KAMPUS-2";

/** Prefiks "1-"/"2-" adalah nomor kampus; ruang tanpa prefiks dicatat di Kampus 2. */
export function roomBuildingCode(roomCode: string): string {
  const match = roomCode.match(/^([12])-/);
  return match ? `KAMPUS-${match[1]}` : DEFAULT_ROOM_BUILDING_CODE;
}

export function normalizeCourseName(name: string): string {
  return name.replace(/\s+/g, " ").trim().toUpperCase();
}

/**
 * Kelas semester 7 ke atas bersifat kondisional: jadwal SIAKAD hanya mengisi slot input,
 * sehingga sesi beririsan di kelas yang sama diperbolehkan dan diberi label.
 */
export const CONDITIONAL_SEMESTER_MIN = 7;
export const CONDITIONAL_CLASS_LABEL = "Kondisional";

export function isConditionalSemester(semester: number | null): boolean {
  return semester !== null && semester >= CONDITIONAL_SEMESTER_MIN;
}

export function buildSemesterClassLabel(
  prodi: string,
  semester: number | null,
  section: string
): string {
  return semester ? `${prodi}-${semester}${section}` : `${prodi}-?${section}`;
}

// ---------------------------------------------------------------------------
// Bentrok jadwal: kelas, ruang, atau dosen yang sama pada jam yang beririsan
// ---------------------------------------------------------------------------

export interface ScheduleSlot {
  id?: string;
  class_id: string;
  lecturer_id: string | null;
  room_id: string | null;
  day_of_week: DayOfWeek;
  start_time: string;
  end_time: string;
}

export type ConflictKind = "kelas" | "ruang" | "dosen";

export interface ScheduleConflict<T extends ScheduleSlot> {
  kind: ConflictKind;
  other: T;
}

export function findScheduleConflicts<T extends ScheduleSlot>(
  candidate: ScheduleSlot,
  existing: T[]
): ScheduleConflict<T>[] {
  const conflicts: ScheduleConflict<T>[] = [];
  for (const other of existing) {
    if (candidate.id && other.id === candidate.id) continue;
    if (other.day_of_week !== candidate.day_of_week) continue;
    if (!rangesOverlap(candidate.start_time, candidate.end_time, other.start_time, other.end_time)) {
      continue;
    }
    if (other.class_id === candidate.class_id) {
      conflicts.push({ kind: "kelas", other });
    } else if (candidate.room_id && other.room_id === candidate.room_id) {
      conflicts.push({ kind: "ruang", other });
    } else if (candidate.lecturer_id && other.lecturer_id === candidate.lecturer_id) {
      conflicts.push({ kind: "dosen", other });
    }
  }
  return conflicts;
}

/** Sama dengan pola kode kelas Data Master (contoh MPI-26A); kode ini tetap sepanjang masa studi. */
export function buildClassCode(prodi: string, angkatanYear: string, section: string): string {
  return `${prodi}-${angkatanYear}${section}`;
}
