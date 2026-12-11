import { test, expect } from "@playwright/test";
import ExcelJS from "exceljs";
import { distanceMeters, matchZone } from "../src/lib/absensi/geo";
import { buildRekapRow, holidayName, indexCatatan, jakartaTime, nextKind } from "../src/lib/absensi/rekap";
import { buildAbsensiWorkbook } from "../src/lib/absensi/excel";
import { detectKampus, jadwalHint, kampusMengajar } from "../src/lib/absensi/sesi";
import type { AbsensiCatatan, AbsensiPeserta, AbsensiSettings, AbsensiZona } from "../src/types/absensi";

const KAMPUS_1: AbsensiZona = { id: "z1", nama: "Kampus 1", latitude: -8.451008, longitude: 114.099032, radius_m: 120, is_active: true };
const KAMPUS_2: AbsensiZona = { id: "z2", nama: "Kampus 2", latitude: -8.44099, longitude: 114.11293, radius_m: 170, is_active: true };

const SETTINGS: AbsensiSettings = {
  staf_batas_datang: "07:55",
  staf_batas_pulang: "13:30",
  libur_mingguan: [5],
  max_accuracy_m: 100,
  foto_retensi_hari: 60,
  updated_at: null,
  updated_by: null,
};

const peserta = (kategori: AbsensiPeserta["kategori"]): AbsensiPeserta => ({
  id: `p-${kategori}`,
  nipy: "1234567",
  full_name: kategori === "staf" ? "Staf Uji" : "Dosen Uji",
  jabatan: kategori === "staf" ? "Staf FTK" : "Dosen FTK",
  kategori,
  lecturer_id: null,
  phone: null,
  link_token: "token-uji-tidak-dipakai-000",
  link_rotated_at: "2026-11-01T00:00:00Z",
  is_active: true,
  created_at: "2026-11-01T00:00:00Z",
});

let seq = 0;
/** jam dalam WIB, disimpan sebagai UTC (WIB = UTC+7). */
const catatan = (pesertaId: string, date: string, kind: AbsensiCatatan["kind"], wib: string, status: AbsensiCatatan["status"] = "sah"): AbsensiCatatan => ({
  id: `c-${(seq += 1)}`,
  peserta_id: pesertaId,
  kind,
  recorded_at: new Date(`${date}T${wib}:00+07:00`).toISOString(),
  attendance_date: date,
  latitude: KAMPUS_1.latitude,
  longitude: KAMPUS_1.longitude,
  accuracy_m: 10,
  zona_nama: "Kampus 1",
  distance_m: 0,
  status,
  keterangan: null,
  shared_device: false,
  has_photo: true,
  photo_deleted: false,
  verified_by: null,
  verified_at: null,
});

test.describe("Absensi: logika zona & rekap", () => {
  test("Jarak haversine dan pencocokan zona kampus", () => {
    expect(distanceMeters(KAMPUS_1.latitude, KAMPUS_1.longitude, KAMPUS_1.latitude, KAMPUS_1.longitude)).toBe(0);
    // Kampus 1 ke Kampus 2 sekitar 1,9 km.
    const antarKampus = distanceMeters(KAMPUS_1.latitude, KAMPUS_1.longitude, KAMPUS_2.latitude, KAMPUS_2.longitude);
    expect(antarKampus).toBeGreaterThan(1700);
    expect(antarKampus).toBeLessThan(2100);

    const diKampus2 = matchZone([KAMPUS_1, KAMPUS_2], -8.4412, 114.1128);
    expect(diKampus2.inside).toBe(true);
    expect(diKampus2.zona?.nama).toBe("Kampus 2");

    const diLuar = matchZone([KAMPUS_1, KAMPUS_2], -8.47, 114.099032);
    expect(diLuar.inside).toBe(false);
    expect(diLuar.zona?.nama).toBe("Kampus 1");

    expect(matchZone([{ ...KAMPUS_1, is_active: false }], KAMPUS_1.latitude, KAMPUS_1.longitude).zona).toBeNull();
  });

  test("Zona yang memuat titik menang atas zona lain yang lebih dekat", () => {
    const besar: AbsensiZona = { ...KAMPUS_1, id: "zb", nama: "Besar", radius_m: 500 };
    const kecilDekat: AbsensiZona = { ...KAMPUS_1, id: "zk", nama: "Kecil", latitude: -8.4535, radius_m: 30 };
    // Titik 200 m selatan pusat Kampus 1: di dalam "Besar", di luar "Kecil" walau lebih dekat ke pusatnya.
    const hasil = matchZone([kecilDekat, besar], -8.4528, 114.099032);
    expect(hasil.zona?.nama).toBe("Besar");
    expect(hasil.inside).toBe(true);
  });

  test("Jam WIB, libur Jumat, dan urutan datang lalu pulang", () => {
    expect(jakartaTime("2026-12-07T00:56:00Z")).toBe("07:56");
    expect(holidayName("2026-12-11", [5])).toMatch(/Jumat/);
    expect(holidayName("2026-12-10", [5])).toBeNull();
    expect(nextKind({ datang: null, pulang: null })).toBe("datang");
    expect(nextKind({ datang: {}, pulang: null })).toBe("pulang");
    expect(nextKind({ datang: {}, pulang: {} })).toBeNull();
  });

  test("Rekap staf: terlambat, pulang awal, tanpa keterangan, dan luar zona menunggu tidak dihukum", () => {
    const staf = peserta("staf");
    const list = [
      // Senin 7 Des: tepat waktu
      catatan(staf.id, "2026-12-07", "datang", "07:55"),
      catatan(staf.id, "2026-12-07", "pulang", "13:30"),
      // Selasa 8 Des: terlambat & pulang awal
      catatan(staf.id, "2026-12-08", "datang", "07:56"),
      catatan(staf.id, "2026-12-08", "pulang", "13:00"),
      // Rabu 9 Des: datang tanpa pulang
      catatan(staf.id, "2026-12-09", "datang", "07:30"),
      // Kamis 10 Des: luar zona menunggu verifikasi
      catatan(staf.id, "2026-12-10", "datang", "07:40", "menunggu"),
      // Jumat 11 Des libur, Sabtu 12 Des tidak absen (hari kerja lampau)
    ];
    const days = indexCatatan(list).get(staf.id);
    const dates = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"];
    const row = buildRekapRow(staf, days, dates, SETTINGS, "2026-12-13");
    expect(row.hadir).toBe(3);
    expect(row.terlambat).toBe(1);
    expect(row.pulangAwal).toBe(1);
    expect(row.tidakPulang).toBe(1);
    expect(row.menunggu).toBe(1);
    expect(row.tanpaKeterangan).toBe(1);

    // Hari ini belum selesai: tidak dihitung tanpa keterangan.
    expect(buildRekapRow(staf, undefined, ["2026-12-14"], SETTINGS, "2026-12-14").tanpaKeterangan).toBe(0);
  });

  test("Rekap dosen tanpa aturan jam", () => {
    const dosen = peserta("dosen");
    const list = [catatan(dosen.id, "2026-12-08", "datang", "10:15"), catatan(dosen.id, "2026-12-08", "pulang", "11:00")];
    const row = buildRekapRow(dosen, indexCatatan(list).get(dosen.id), ["2026-12-07", "2026-12-08"], SETTINGS, "2026-12-13");
    expect(row.hadir).toBe(1);
    expect(row.terlambat).toBe(0);
    expect(row.pulangAwal).toBe(0);
    expect(row.tanpaKeterangan).toBe(0);
    expect(row.totalMinutes).toBe(45);
  });

  test("Ekspor Excel berisi sheet rekap staf, dosen, dan log", async () => {
    const staf = peserta("staf");
    const buffer = await buildAbsensiWorkbook({
      month: "2026-12",
      peserta: [staf, peserta("dosen")],
      settings: SETTINGS,
      catatan: [catatan(staf.id, "2026-12-07", "datang", "07:50")],
      today: "2026-12-13",
    });
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
    expect(workbook.worksheets.map((s) => s.name)).toEqual(["Rekap Staf", "Rekap Dosen", "Log Absen"]);
  });

  test("Deteksi kampus dan pengingat jam kelas di form absen", () => {
    expect(detectKampus([KAMPUS_1, KAMPUS_2], -8.4412, 114.1128)).toMatchObject({ nama: "Kampus 2", inside: true });
    const luar = detectKampus([KAMPUS_1, KAMPUS_2], -8.455, 114.099032);
    expect(luar.inside).toBe(false);
    expect(luar.nama).toBe("Kampus 1");
    expect(luar.distance).toBeGreaterThan(400);

    const jadwal = [
      { start: "08:00", end: "09:40", course_name: "A", room: "C-101", kampus: "Kampus 2" },
      { start: "10:00", end: "11:40", course_name: "B", room: "SM-1", kampus: "Kampus 1" },
    ];
    const entry = { time: "07:50", status: "sah" as const, zona_nama: "Kampus 2" };
    const kosong = { date: "2026-12-10", datang: null, pulang: null };
    expect(jadwalHint(jadwal, kosong, "07:30")).toBe("Kelas pertama mulai 08:00 di Kampus 2, Ruang C-101.");
    expect(jadwalHint(jadwal, kosong, "08:30")).toMatch(/sudah mulai 08:00/);
    expect(jadwalHint(jadwal, { ...kosong, datang: entry }, "10:30")).toBe("Kelas terakhir selesai 11:40. Absen Pulang setelah kelas selesai.");
    expect(jadwalHint(jadwal, { ...kosong, datang: entry }, "12:00")).toMatch(/sudah selesai 11:40/);
    expect(jadwalHint(jadwal, { ...kosong, datang: entry, pulang: entry }, "12:00")).toBeNull();
    expect(jadwalHint([], kosong, "07:00")).toBeNull();
    expect(kampusMengajar(jadwal)).toEqual(["Kampus 2", "Kampus 1"]);
  });
});
