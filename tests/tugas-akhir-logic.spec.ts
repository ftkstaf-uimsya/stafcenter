import { test, expect } from "@playwright/test";
import { buildTaWorkbook, parseTaWorkbook, planTaImport } from "../src/lib/tugas-akhir/excel";
import { parseRegistration } from "../src/lib/tugas-akhir/registration";
import { SYARAT_BERKAS, isValidBerkas } from "../src/lib/tugas-akhir/requirements";
import { hitungRekap } from "../src/lib/tugas-akhir/status";
import { InputError, parseMahasiswaInput } from "../src/lib/tugas-akhir/validate";
import type { TaMahasiswa } from "../src/types/tugas-akhir";

function mahasiswa(overrides: Partial<TaMahasiswa> = {}): TaMahasiswa {
  return {
    id: "id-1",
    nim: "0012345",
    nis: "NIS-01",
    nama: "Mahasiswa Uji",
    tahun_masuk: 2023,
    prodi: "MPI",
    jenis_ta: "skripsi",
    judul: "Judul Uji",
    ujian_seminar: false,
    revisi_seminar: false,
    ujian_ta: false,
    revisi_ta: false,
    validasi_ijazah: false,
    komentar: null,
    ...overrides,
  };
}

test.describe("Logika Tugas Akhir", () => {
  test("Rekap membagi tiap mahasiswa ke tepat satu status", () => {
    const rekap = hitungRekap([
      mahasiswa(),
      mahasiswa({ ujian_seminar: true, jenis_ta: "artikel" }),
      mahasiswa({ ujian_seminar: true, revisi_seminar: true, jenis_ta: "buku", validasi_ijazah: true }),
    ]);
    expect(rekap.seminar).toEqual({ belum: 1, revisi: 1, sudah: 1 });
    expect(rekap.ta).toEqual({ belum: 3, revisi: 0, sudah: 0 });
    expect(rekap.validasi).toEqual({ belum: 2, sudah: 1 });
    expect([rekap.total, rekap.skripsi, rekap.artikel, rekap.buku]).toEqual([3, 1, 1, 1]);
  });

  test("Hanya JPG maksimal 10 MB yang diterima", () => {
    expect(isValidBerkas("a.jpg", 1000)).toBe(true);
    expect(isValidBerkas("a.JPEG", 10 * 1024 * 1024)).toBe(true);
    expect(isValidBerkas("a.pdf", 1000)).toBe(false);
    expect(isValidBerkas("a.jpg", 10 * 1024 * 1024 + 1)).toBe(false);
    expect(isValidBerkas("a.jpg", 0)).toBe(false);
  });

  test("NIM berisi karakter path ditolak dan kolom asing dibuang", () => {
    expect(() => parseMahasiswaInput({ nim: "../rahasia", nis: "1234", nama: "Uji" })).toThrow(InputError);
    const input = parseMahasiswaInput({ nim: "ab123", nis: "1234", nama: "  Uji   Coba ", id: "x" });
    expect(input.nim).toBe("AB123");
    expect(input.nama).toBe("Uji Coba");
    expect(input).not.toHaveProperty("id");
  });

  test("Pendaftaran publik hanya menerima path tmp buatan server, satu berkas per syarat", () => {
    const path = (i: number) => `tmp/00000000-0000-4000-8000-00000000000${i}.jpg`;
    const raw = (pathOf: (i: number) => string) => ({
      jenis_ujian: "seminar_proposal",
      nama: "Mahasiswa Uji",
      nim: "12345",
      nis: "67890",
      tahun_masuk: "2023",
      prodi: "MPI",
      berkas: Object.fromEntries(SYARAT_BERKAS.map(({ key }, i) => [key, { path: pathOf(i), name: "a.jpg" }])),
    });
    expect(parseRegistration(raw(path)).files).toHaveLength(SYARAT_BERKAS.length);
    expect(() => parseRegistration(raw(() => path(0)))).toThrow(InputError);
    expect(() => parseRegistration(raw((i) => `2023/MPI/12345/${i}.jpg`))).toThrow(InputError);
  });

  test("Ekspor bisa diimpor ulang tanpa perubahan; sel kosong tidak menghapus data", async () => {
    const existing = mahasiswa({ ujian_seminar: true });
    const same = planTaImport(await parseTaWorkbook(await buildTaWorkbook([existing])), [existing]);
    expect(same.summary).toMatchObject({ totalRows: 1, baru: 0, diubah: 0, sama: 1, issues: [] });

    const blanked = await parseTaWorkbook(await buildTaWorkbook([mahasiswa({ ujian_seminar: true, judul: null })]));
    expect(planTaImport(blanked, [existing]).summary.sama).toBe(1);
  });

  test("Impor menghitung baris baru, berubah, dan bermasalah", async () => {
    const existing = mahasiswa();
    const parsed = await parseTaWorkbook(
      await buildTaWorkbook([
        mahasiswa({ ujian_seminar: true }),
        mahasiswa({ nim: "99999" }),
        mahasiswa({ nim: "99999" }),
        mahasiswa({ nim: "1" }),
      ])
    );
    const { summary, upserts } = planTaImport(parsed, [existing]);
    expect(summary).toMatchObject({ totalRows: 4, baru: 1, diubah: 1, sama: 0 });
    expect(summary.issues.map((i) => i.rowNumber)).toEqual([4, 5]);
    expect(upserts).toHaveLength(2);
  });
});
