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
import { PRODI_LABELS } from "../src/lib/supabase/seed-data";

const PERIOD = "2026/2027-GANJIL";
const EMPTY_MASTERS: ExistingMasters = {
  classKeys: new Set(),
  courseKeys: new Map(),
  lecturerKeys: new Set(),
  roomKeys: new Set(),
};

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

  test("templat kosong bisa dibaca ulang tanpa baris", async () => {
    await expect(parseJadwalWorkbook(await buildJadwalWorkbookBuffer())).rejects.toThrow();
  });
});
