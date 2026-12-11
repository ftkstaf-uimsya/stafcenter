import { test, expect, type Page, type Route } from "@playwright/test";
import type { AbsenPublicData, AbsenSubmitResult } from "../src/types/absensi";

/**
 * Tes non-destruktif. API publik /api/absen/* di-mock lewat page.route sehingga tidak ada data yang ditulis
 * ke database. Jalankan terhadap server lokal: PLAYWRIGHT_BASE_URL=http://localhost:3000.
 */

const KODE = "AbCdEfGhIjKlMnOpQrStUv";
const ZERO_UUID = "00000000-0000-0000-0000-000000000000";
const KAMPUS_1 = { latitude: -8.451008, longitude: 114.099032 };

function publicData(overrides: Partial<AbsenPublicData> = {}): AbsenPublicData {
  return {
    peserta: { full_name: "Dosen Uji Coba", nipy: "201410158", jabatan: "Dosen FTK", kategori: "dosen" },
    serverTime: new Date().toISOString(),
    today: { date: "2026-12-10", datang: null, pulang: null },
    holiday: null,
    nextKind: "datang",
    history: [],
    zona: [
      { nama: "Kampus 1", latitude: -8.451008, longitude: 114.099032, radius_m: 120, is_active: true },
      { nama: "Kampus 2", latitude: -8.44099, longitude: 114.11293, radius_m: 170, is_active: true },
    ],
    jadwal: [{ start: "08:00", end: "09:40", course_name: "Bahasa Indonesia", room: "C-101", kampus: "Kampus 2" }],
    ...overrides,
  };
}

const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

async function takePhoto(page: Page) {
  await page.getByRole("button", { name: "Ambil Foto" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Jepret Foto" }).click();
  await dialog.getByRole("button", { name: "Gunakan Foto Ini" }).click();
  await expect(page.getByAltText("Pratinjau foto absensi")).toBeVisible();
}

test.describe("Absensi: keamanan rute", () => {
  test("Halaman admin wajib login dan API admin menolak tanpa sesi", async ({ page, request, baseURL }) => {
    await page.goto("/absensi/verifikasi");
    // Dengan Supabase: proxy mengalihkan ke /login. Mode data seed (tanpa Supabase): menu menolak dengan pesan jelas.
    await expect(
      page.getByRole("heading", { name: /Masuk/i }).or(page.getByText("Menu Absensi membutuhkan koneksi Supabase"))
    ).toBeVisible();

    for (const path of ["data", "export?month=2026-12", `foto/${ZERO_UUID}`]) {
      expect((await request.get(`/api/absensi/${path}`)).status(), path).toBe(401);
    }
    const mutate = await request.post("/api/absensi/mutate", {
      headers: { Origin: baseURL ?? "" },
      data: { action: "rotate_link", id: ZERO_UUID },
    });
    expect(mutate.status()).toBe(401);
  });

  test("Cron hapus foto menolak tanpa CRON_SECRET", async ({ request }) => {
    expect((await request.get("/api/absensi/cleanup")).status()).toBe(401);
    const wrong = await request.get("/api/absensi/cleanup", { headers: { Authorization: "Bearer salah-salah-salah-salah" } });
    expect(wrong.status()).toBe(401);
  });

  test("Kirim absen lintas situs ditolak", async ({ request }) => {
    const res = await request.post(`/api/absen/${KODE}`, {
      headers: { Origin: "https://contoh-situs-lain.test" },
      multipart: { kind: "datang" },
    });
    expect(res.status()).toBe(403);
  });

  test("Halaman absen publik tidak diindeks dan mengizinkan GPS", async ({ page }) => {
    await page.route(`**/api/absen/${KODE}`, (route) => json(route, 200, publicData()));
    const res = await page.goto(`/absen/${KODE}`);
    expect(res?.headers()["permissions-policy"] ?? "").toContain("geolocation=(self)");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
});

test.describe("Absensi: form publik /absen/[kode]", () => {
  test.use({
    permissions: ["camera", "geolocation"],
    geolocation: { ...KAMPUS_1, accuracy: 12 },
  });

  test("Identitas terkunci, koordinat terbaca, lalu absen datang terkirim", async ({ page }) => {
    let submitted: { kind: string; latitude: string; hasPhoto: boolean } | null = null;
    let afterSubmit = false;
    await page.route(`**/api/absen/${KODE}`, async (route) => {
      if (route.request().method() === "POST") {
        const body = route.request().postDataBuffer()?.toString("latin1") ?? "";
        const field = (name: string) => body.match(new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r]*)`))?.[1] ?? "";
        submitted = { kind: field("kind"), latitude: field("latitude"), hasPhoto: body.includes('name="foto"') };
        afterSubmit = true;
        const result: AbsenSubmitResult = {
          message: "Absen datang tercatat pukul 07:41 WIB di Kampus 1.",
          status: "sah",
          zona_nama: "Kampus 1",
          distance_m: 0,
          time: "07:41",
        };
        return json(route, 201, result);
      }
      const entry = { time: "07:41", status: "sah" as const, zona_nama: "Kampus 1" };
      return json(
        route,
        200,
        afterSubmit
          ? publicData({
              today: { date: "2026-12-10", datang: entry, pulang: null },
              nextKind: "pulang",
              history: [{ date: "2026-12-10", datang: entry, pulang: null }],
            })
          : publicData()
      );
    });

    await page.goto(`/absen/${KODE}`);
    await expect(page.getByRole("heading", { name: "Daftar Hadir Harian" })).toBeVisible();
    await expect(page.getByLabel("Nama")).toHaveValue("Dosen Uji Coba");
    await expect(page.getByLabel("NIPY")).toHaveAttribute("readonly", "");
    await expect(page.getByText("-8.451008")).toBeVisible();
    await expect(page.getByText("114.099032")).toBeVisible();
    // Kampus terdeteksi langsung di HP, dibandingkan dengan kampus jadwal mengajar hari ini.
    await expect(page.getByText("Anda di Kampus 1")).toBeVisible();
    await expect(page.getByText("Jadwal mengajar Anda hari ini di Kampus 2.")).toBeVisible();
    await expect(page.getByRole("region", { name: "Jadwal mengajar hari ini" })).toContainText("Bahasa Indonesia");

    // Jenis absen berikutnya terpilih otomatis; tanpa foto, form menolak sebelum mengirim.
    await expect(page.getByLabel("Datang")).toBeChecked();
    await page.getByRole("button", { name: "Kirim Absen Datang" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Ambil bukti foto" })).toBeVisible();

    await takePhoto(page);
    await page.getByRole("button", { name: "Kirim Absen Datang" }).click();

    await expect(page.getByRole("status").filter({ hasText: "Absen datang tercatat" })).toBeVisible();
    expect(submitted).toEqual({ kind: "datang", latitude: String(KAMPUS_1.latitude), hasPhoto: true });
    // Setelah datang tercatat, pilihan Datang terkunci dan riwayat terisi.
    await expect(page.getByLabel("Datang")).toBeDisabled();
    await expect(page.getByRole("region", { name: "Riwayat absen 7 hari" })).toContainText("Kampus 1");
  });

  test("Di luar zona: server meminta keterangan, kolom keterangan muncul", async ({ page }) => {
    await page.route(`**/api/absen/${KODE}`, (route) =>
      route.request().method() === "POST"
        ? json(route, 422, { error: "Lokasi Anda 1.200 m dari Kampus 1. Tulis keterangan lalu kirim lagi.", code: "LUAR_ZONA" })
        : json(route, 200, publicData())
    );
    await page.goto(`/absen/${KODE}`);
    await page.getByLabel("Datang").check();
    await takePhoto(page);
    await expect(page.getByLabel(/Keterangan/)).toHaveCount(0);
    await page.getByRole("button", { name: "Kirim Absen Datang" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Tulis keterangan" })).toBeVisible();
    await expect(page.getByLabel(/Keterangan \(wajib di luar zona\)/)).toBeVisible();
  });

  test("Di luar zona: form langsung menyebut jarak ke kampus terdekat", async ({ page, context }) => {
    await context.setGeolocation({ latitude: -8.455, longitude: 114.099032, accuracy: 15 });
    await page.route(`**/api/absen/${KODE}`, (route) => json(route, 200, publicData()));
    await page.goto(`/absen/${KODE}`);
    await expect(page.getByText(/Di luar zona kampus · \d+ m dari Kampus 1/)).toBeVisible();
  });

  test("Absen hari ini lengkap: tombol kirim diganti pesan selesai", async ({ page }) => {
    const entry = { time: "07:41", status: "sah" as const, zona_nama: "Kampus 1" };
    await page.route(`**/api/absen/${KODE}`, (route) =>
      json(route, 200, publicData({ today: { date: "2026-12-10", datang: entry, pulang: entry }, nextKind: null }))
    );
    await page.goto(`/absen/${KODE}`);
    await expect(page.getByText("Absen datang dan pulang hari ini sudah lengkap.")).toBeVisible();
    await expect(page.getByRole("button", { name: /Kirim Absen/ })).toHaveCount(0);
  });

  test("Link tidak dikenal menampilkan pesan galat", async ({ page }) => {
    await page.route(`**/api/absen/${KODE}`, (route) => json(route, 404, { error: "Link absen tidak ditemukan atau sudah tidak aktif." }));
    await page.goto(`/absen/${KODE}`);
    await expect(page.getByRole("alert").filter({ hasText: "Link absen tidak ditemukan" })).toBeVisible();
  });
});
