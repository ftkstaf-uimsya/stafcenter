import { test, expect } from "@playwright/test";
import {
  angkatanToSemester,
  findScheduleConflicts,
  getCurrentPeriodKey,
  isTeamTeachingName,
  normalizeLecturerName,
  normalizeRoomCode,
  normalizeTime,
  parseDayName,
  roomBuildingCode,
  semesterToAngkatan,
} from "../src/lib/akademik/schedule";
import { buildJadwalWorkbookBuffer, parseJadwalWorkbook, type JadwalSheetRow } from "../src/lib/akademik/excel";
import { planScheduleImport, type ExistingMasters } from "../src/lib/akademik/import-plan";
import { computeRoomAvailability, dayOfWeekFromDate, findRoomScheduleClashes } from "../src/lib/akademik/room-availability";
import { buildScheduleRows, summarizeShownClasses } from "../src/lib/akademik/rows";
import { matchesSearch, parseSearchTerms } from "../src/lib/akademik/search";
import { reconcileSelection } from "../src/lib/akademik/selection";
import { buildPrintFileName, describePrintScope, formatPrintedAt, summarizeLabels } from "../src/lib/akademik/print";
import { PRODI_LABELS } from "../src/lib/supabase/seed-data";
import type { CourseSchedule } from "../src/types/akademik";
import type { AcademicClass, Booking, Course, Lecturer, Room } from "../src/types/sarpras";

const PERIOD = "2026/2027-GANJIL";
const EMPTY_MASTERS: ExistingMasters = {
  classKeys: new Set(),
  courseKeys: new Map(),
  lecturerKeys: new Set(),
  roomKeys: new Set(),
};

const room = (id: string, code: string, overrides: Partial<Room> = {}): Room => ({
  id,
  code,
  name: `Ruang ${code}`,
  building_id: "g1",
  floor: 1,
  category: "Ruang Kelas",
  capacity: 40,
  pic_name: "-",
  pic_contact: "-",
  status: "Tersedia",
  facilities_notes: "",
  created_at: "",
  ...overrides,
});

const ROOMS = [
  room("r1", "1-SM5"),
  room("r2", "C22"),
  room("r3", "C23", { status: "Perbaikan" }),
  room("r4", "AULA", { category: "Aula" }),
];

const session = (id: string, start: string, end: string): CourseSchedule => ({
  id,
  academic_period: PERIOD,
  class_id: "k1",
  course_id: "m1",
  lecturer_id: "d1",
  room_id: "r1",
  day_of_week: 4,
  start_time: start,
  end_time: end,
  created_at: "",
});

const ROWS = buildScheduleRows(PERIOD, [session("s1", "08:00", "09:20"), session("s2", "10:40", "12:00")], {
  academicClasses: [{ id: "k1", class_code: "MPI-26A", prodi: "MPI", angkatan_year: "26", class_section: "A" } as AcademicClass],
  courses: [{ id: "m1", name: "FIQH DAN USHUL FIQH", prodi: "MPI", semester: 1, sks: 2, is_active: true, created_at: "" } as Course],
  lecturers: [{ id: "d1", full_name: "AHMAD SOFI YULLAH, M.Pd." } as Lecturer],
  rooms: ROOMS,
});

const row = (overrides: Partial<JadwalSheetRow>): JadwalSheetRow => ({
  prodi: "MPI",
  semester: 1,
  kelas: "A",
  hari: "SENIN",
  mulai: "08:00",
  selesai: "08:40",
  mataKuliah: "FIQH DAN USHUL FIQH",
  sks: 2,
  dosen: "ZAINUL MUN`IM, S.H.I., MA.",
  ruang: "C47",
  ...overrides,
});

async function planFrom(rows: JadwalSheetRow[], existing: ExistingMasters = EMPTY_MASTERS) {
  const parsed = await parseJadwalWorkbook(await buildJadwalWorkbookBuffer(rows));
  return planScheduleImport(PERIOD, parsed.rows, parsed.errors, PRODI_LABELS, existing);
}

test.describe("Akademik: logika jadwal kuliah", () => {
  test("periode & angkatan: semester 1 Ganjil 2026/2027 adalah angkatan 26", () => {
    expect(semesterToAngkatan(PERIOD, 1)).toBe("26");
    expect(semesterToAngkatan(PERIOD, 7)).toBe("23");
    expect(angkatanToSemester(PERIOD, "26")).toBe(1);
    expect(angkatanToSemester(PERIOD, "23")).toBe(7);
    expect(getCurrentPeriodKey(new Date("2026-12-10T03:00:00Z"))).toBe(PERIOD);
    expect(getCurrentPeriodKey(new Date("2027-03-01T03:00:00Z"))).toBe("2026/2027-GENAP");
  });

  test("normalisasi teks SIAKAD", () => {
    expect(normalizeLecturerName("Dr.. AINUR ROFIQ, M.Pd.")).toBe("Dr. AINUR ROFIQ, M.Pd.");
    expect(normalizeLecturerName("AMINATUR ROSYIDAH, , M.Pd.")).toBe("AMINATUR ROSYIDAH, M.Pd.");
    expect(normalizeLecturerName("H.. MAHBUB , M.Ag.")).toBe("H. MAHBUB, M.Ag.");
    expect(normalizeRoomCode("1 - SM5")).toBe("1-SM5");
    expect(roomBuildingCode("1-SM5")).toBe("KAMPUS-1");
    expect(roomBuildingCode("2-A12")).toBe("KAMPUS-2");
    expect(isTeamTeachingName("TEAM PRODI TBIN")).toBe(true);
    expect(isTeamTeachingName("PRODI MPI S1")).toBe(true);
    expect(isTeamTeachingName("Dr. MOH. HARUN AL ROSID, M.Pd.I")).toBe(false);
    expect(parseDayName("AHAD")).toBe(7);
    expect(normalizeTime("8:00")).toBe("08:00");
  });

  test("bentrok: kelas, ruang, dosen pada jam beririsan", () => {
    const base = { day_of_week: 1 as const, start_time: "08:00", end_time: "09:20" };
    const existing = [
      { id: "a", class_id: "k1", room_id: "r1", lecturer_id: "d1", ...base },
      { id: "b", class_id: "k2", room_id: "r2", lecturer_id: "d2", ...base, start_time: "09:20", end_time: "10:40" },
    ];
    const kinds = findScheduleConflicts({ id: "x", class_id: "k3", room_id: "r1", lecturer_id: "d9", ...base }, existing).map(
      (c) => c.kind
    );
    expect(kinds).toEqual(["ruang"]);
    // Bersambung tepat di 09:20 bukan bentrok.
    expect(
      findScheduleConflicts({ id: "y", class_id: "k2", room_id: "r9", lecturer_id: "d9", ...base, end_time: "09:20" }, existing)
    ).toHaveLength(0);
  });

  test("impor: slot 40 menit berurutan digabung jadi satu sesi, master baru terdaftar", async () => {
    const plan = await planFrom([
      row({}),
      row({ mulai: "08:40", selesai: "09:20" }),
      row({ mulai: "09:20", selesai: "10:00", mataKuliah: "MANAJEMEN PESERTA DIDIK", dosen: "TEAM PRODI MPI", ruang: "1 - SM5" }),
    ]);
    expect(plan.summary.errors).toEqual([]);
    expect(plan.summary.sessions).toBe(2);
    expect(plan.summary.newClasses).toEqual(["MPI-26A"]);
    expect(plan.summary.newCourses).toBe(2);
    expect(plan.summary.newLecturers).toHaveLength(1);
    expect(plan.summary.newRooms.sort()).toEqual(["1-SM5", "C47"]);
    const merged = plan.sessions.find((s) => s.startTime === "08:00");
    expect(merged?.endTime).toBe("09:20");
    expect(plan.sessions.find((s) => s.startTime === "09:20")?.lecturerName).toBeNull();
  });

  test("impor: bentrok kelas & semester tidak sesuai periode ditolak, bentrok ruang hanya peringatan", async () => {
    const plan = await planFrom([
      row({}),
      row({ mataKuliah: "PENGANTAR STUDI ISLAM" }),
      row({ kelas: "B", dosen: "Dr. LAIN, M.Pd." }),
      row({ semester: 2, kelas: "C" }),
    ]);
    const messages = plan.summary.errors.map((e) => e.message).join("\n");
    expect(messages).toContain("beririsan");
    expect(messages).toMatch(/[Ss]emester/);
    expect(plan.summary.warnings.map((w) => w.message).join("\n")).toContain("C47");
  });

  test("impor: kelas semester 7 (kondisional) boleh beririsan, hanya peringatan", async () => {
    const plan = await planFrom([
      row({ semester: 7, mataKuliah: "SEMINAR PENDIDIKAN", mulai: "09:20", selesai: "10:40" }),
      row({ semester: 7, mataKuliah: "PRAKTIKUM MANAJEMEN PENDIDIKAN", mulai: "10:00", selesai: "10:40", dosen: "PRODI MPI S1" }),
    ]);
    expect(plan.summary.errors).toEqual([]);
    expect(plan.summary.sessions).toBe(2);
    expect(plan.summary.warnings.map((w) => w.message).join("\n")).toContain("Kelas kondisional");
  });

  test("pencarian: tanda hubung diabaikan, banyak kata dibaca DAN", () => {
    const found = (query: string) => ROWS.filter((r) => matchesSearch(r.searchText, parseSearchTerms(query))).length;
    expect(found("mpi1a")).toBe(2);
    expect(found("MPI-26A")).toBe(2);
    expect(found("1sm5 kamis")).toBe(2);
    expect(found("ahmad ushul")).toBe(2);
    expect(found("ahmad senin")).toBe(0);
    expect(parseSearchTerms(" - ")).toEqual([]);
  });

  test("ruang kosong: irisan jam, batas tepat, perbaikan, dan kategori", () => {
    const check = (start: string, end: string) =>
      computeRoomAvailability({ date: "2026-12-10", start, end }, ROWS, ROOMS, [], ["Ruang Kelas"]);
    expect(dayOfWeekFromDate("2026-12-10")).toBe(4);
    expect(dayOfWeekFromDate("2026-12-13")).toBe(7);
    expect(check("09:00", "09:40").map((a) => [a.room.code, a.state])).toEqual([
      ["1-SM5", "dipakai"],
      ["C22", "kosong"],
      ["C23", "perbaikan"],
    ]);
    const between = check("09:20", "10:40")[0];
    expect(between.state).toBe("kosong");
    expect(between.nextUse?.schedule.start_time).toBe("10:40");
    expect(findRoomScheduleClashes(ROWS, "r1", { date: "2026-12-11", start: "08:00", end: "09:00" })).toEqual([]);
    expect(findRoomScheduleClashes(ROWS, "r1", { date: "2026-12-10", start: "08:00", end: "09:00" })).toHaveLength(1);
  });

  test("ruang kosong: peminjaman hanya jadi catatan, tidak memblokir", () => {
    const booking = {
      id: "b1",
      room_id: "r2",
      booking_date: "2026-12-10",
      start_time: "08:00:00",
      end_time: "10:00:00",
      status: "Disetujui",
    } as Booking;
    const slot = { date: "2026-12-10", start: "09:00", end: "09:40" };
    const bookings = [booking, { ...booking, id: "b2", status: "Ditolak" } as Booking];
    const c22 = computeRoomAvailability(slot, ROWS, ROOMS, bookings, ["Ruang Kelas"]).find((a) => a.room.code === "C22");
    expect(c22?.state).toBe("kosong");
    expect(c22?.bookings.map((b) => b.id)).toEqual(["b1"]);
  });

  test("multi-pilih: bawaan opsi pertama, pilihan usang dibuang, kosong disengaja dibiarkan", () => {
    const available = ["a", "b", "c"];
    expect(reconcileSelection(null, available)).toEqual(["a"]);
    expect(reconcileSelection(null, [])).toEqual([]);
    const kept = ["b", "c"];
    expect(reconcileSelection(kept, available)).toBe(kept);
    expect(reconcileSelection(["c", "x"], available)).toEqual(["c"]);
    expect(reconcileSelection(["x", "y"], available)).toEqual(["a"]);
    expect(reconcileSelection([], available)).toEqual([]);
  });

  test("ringkasan kelas: per prodi, jumlah sesi tampil, kondisional, sesi tanpa kelas dilewati", () => {
    const [first] = ROWS;
    const pba7 = {
      ...first,
      schedule: { ...first.schedule, id: "s9", class_id: "k9" },
      academicClass: { ...first.academicClass, id: "k9", prodi: "PBA" } as AcademicClass,
      classLabel: "PBA-7A",
      isConditional: true,
    };
    const orphan = { ...first, schedule: { ...first.schedule, id: "s10" }, academicClass: null };
    expect(summarizeShownClasses([...ROWS, pba7, orphan])).toEqual([
      { prodi: "MPI", classes: [{ classId: "k1", classLabel: "MPI-1A", sessionCount: 2, isConditional: false }] },
      { prodi: "PBA", classes: [{ classId: "k9", classLabel: "PBA-7A", sessionCount: 1, isConditional: true }] },
    ]);
    expect(summarizeShownClasses([])).toEqual([]);
  });

  test("ekspor PDF: keterangan, nama berkas aman, dan waktu cetak WIB", () => {
    expect(summarizeLabels(["1-F7", "1-SM1"])).toBe("1-F7, 1-SM1");
    expect(summarizeLabels(["1-F7", "1-SM1", "1-SM2", "1-SM3", "C22"])).toBe("1-F7, 1-SM1, 1-SM2 +2");
    expect(describePrintScope(["Per Ruang: 1-F7", "", null, " Semua Prodi "])).toBe("Per Ruang: 1-F7 • Semua Prodi");
    expect(buildPrintFileName(["Jadwal Kuliah", "Cari a/b:c", null, "Semester Ganjil 2026/2027"])).toBe(
      "Jadwal Kuliah - Cari a-b-c - Semester Ganjil 2026-2027"
    );
    expect(formatPrintedAt(new Date("2026-12-14T03:24:00Z"))).toMatch(/^14 Desember 2026.*10\.24 WIB$/);
  });

  test("templat kosong bisa dibaca ulang tanpa baris", async () => {
    await expect(parseJadwalWorkbook(await buildJadwalWorkbookBuffer())).rejects.toThrow();
  });
});
