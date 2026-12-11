import { test, expect, type Page } from "@playwright/test";

async function loginAsMasterAdmin(page: Page) {
  const username = process.env.E2E_USERNAME;
  const password = process.env.E2E_PASSWORD;
  test.skip(
    !username || !password,
    "Set E2E_USERNAME dan E2E_PASSWORD (akun Master Admin) sebelum menjalankan tes."
  );
  await page.goto("/login");
  await page.getByLabel("Username *").fill(username ?? "");
  await page.getByLabel("Kata Sandi *").fill(password ?? "");
  await page.getByRole("button", { name: /Masuk ke FTK UIMSYA|Masuk/i }).click();
  await page.waitForURL(/\/(beranda|sarpras|tugas-akhir)/, { timeout: 20_000 });
}

const ZERO_UUID = "00000000-0000-0000-0000-000000000000";

const JPG_FIELDS = [
  /Baca Al Qur'an/,
  /Bahasa Inggris\/Arab/,
  /Lunas SPP/,
  /Lembar Persetujuan/,
  /Kartu Bimbingan/,
  /Cek Plagiasi/,
  /Validasi Ijazah/,
  /Draft Artikel/,
];

test.describe("Tugas Akhir: halaman publik & keamanan", () => {
  test("Halaman staf wajib login dan API staf menolak tanpa sesi", async ({ page, request, baseURL }) => {
    await page.goto("/tugas-akhir/pendaftaran");
    await expect(page).toHaveURL(/\/login/);

    for (const path of ["data", "export", "template", `file/${ZERO_UUID}?key=spp`]) {
      expect((await request.get(`/api/tugas-akhir/${path}`)).status(), path).toBe(401);
    }
    const res = await request.post("/api/tugas-akhir/mutate", {
      headers: { Origin: baseURL ?? "" },
      data: { action: "delete_mahasiswa", id: ZERO_UUID },
    });
    expect(res.status()).toBe(401);
  });

  test("API publik menolak lintas situs, berkas bukan JPG, dan status tanpa masuk", async ({ request, baseURL }) => {
    const body = { key: "spp", name: "a.jpg", size: 1000 };
    const foreign = await request.post("/api/tugas-akhir/public/upload-url", {
      headers: { Origin: "https://contoh-situs-lain.test" },
      data: body,
    });
    expect(foreign.status()).toBe(403);

    const pdf = await request.post("/api/tugas-akhir/public/upload-url", {
      headers: { Origin: baseURL ?? "" },
      data: { ...body, name: "a.pdf" },
    });
    expect(pdf.status()).toBe(400);
    expect((await request.get("/api/tugas-akhir/public/status")).status()).toBe(401);
  });

  test("Alamat lama dialihkan ke menu baru", async ({ request }) => {
    for (const path of ["/tugas-akhir/skripsi/proposal", "/tugas-akhir/artikel-jurnal/sidang"]) {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status()).toBe(308);
      expect(res.headers().location).toMatch(/\/tugas-akhir$/);
    }
  });

  test("/daftar-ta menampilkan 3 jenis ujian lalu formulir lengkap", async ({ page }) => {
    await page.goto("/daftar-ta");
    await expect(page.getByRole("heading", { name: "Pendaftaran Seminar" })).toBeVisible();
    for (const name of [/Ujian Komprehensif/, /Seminar Buku/]) {
      await expect(page.getByRole("button", { name })).toBeVisible();
    }
    await page.getByRole("button", { name: /Seminar Proposal/ }).click();

    for (const label of ["Nama *", "NIM *", "NIS *", "Tahun Masuk *", "Program Studi *"]) {
      await expect(page.getByLabel(label, { exact: true })).toBeVisible();
    }
    for (const label of JPG_FIELDS) await expect(page.getByLabel(label)).toBeVisible();

    await page.getByLabel(/Lunas SPP/).setInputFiles({
      name: "bukti.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4"),
    });
    await expect(page.getByText(/wajib berformat JPG/)).toBeVisible();
  });

  // Membutuhkan migrasi 020 sudah dijalankan.
  test("/cek-status-ta menolak NIM/NIS salah dengan pesan seragam", async ({ page }) => {
    await page.goto("/cek-status-ta");
    await page.getByLabel("NIM", { exact: true }).fill("UJI-TIDAK-ADA");
    await page.getByLabel("NIS", { exact: true }).fill("UJI-TIDAK-ADA");
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(page.getByText("NIM atau NIS tidak cocok.")).toBeVisible();
  });
});

test.describe("Tugas Akhir: staf", () => {
  // Membutuhkan migrasi 020. Data uji dibuat dan dihapus oleh tes ini sendiri.
  test("Tambah, ubah status, lalu hapus mahasiswa uji", async ({ page }) => {
    await loginAsMasterAdmin(page);
    await page.goto("/tugas-akhir");
    await expect(page.getByRole("heading", { name: "Rekap Tugas Akhir", exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "Rekap Ujian Seminar" })).toBeVisible();

    const nim = `UJI${Date.now()}`;
    const nama = `Mahasiswa Uji ${nim}`;
    await page.getByRole("button", { name: "Tambah Data" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("NIM *").fill(nim);
    await dialog.getByLabel("NIS *").fill(nim);
    await dialog.getByLabel("Nama *").fill(nama);
    await dialog.getByRole("button", { name: "Simpan" }).click();

    await page.getByLabel("Cari Mahasiswa").fill(nim);
    const row = page.getByRole("row").filter({ hasText: nim });
    await expect(row).toBeVisible();
    try {
      const revisi = page
        .getByRole("region", { name: "Rekap Ujian Seminar" })
        .locator("div", { has: page.getByText("Revisi", { exact: true }) })
        .last()
        .getByRole("definition");
      const before = Number(await revisi.textContent());

      await row.getByRole("button", { name: `Edit ${nama}` }).click();
      await page.getByRole("dialog").getByLabel("Ujian Seminar").check();
      await page.getByRole("dialog").getByRole("button", { name: "Simpan" }).click();
      await expect(row.getByText("Sudah", { exact: true })).toBeVisible();
      await expect(revisi).toHaveText(String(before + 1));
    } finally {
      await page.goto("/tugas-akhir");
      await page.getByRole("button", { name: `Hapus ${nama}` }).click();
      await page.getByRole("button", { name: "Ya, Hapus Permanen" }).click();
      await expect(page.getByRole("button", { name: `Hapus ${nama}` })).toHaveCount(0);
    }
  });

  test("Halaman Pendaftaran menampilkan tab status", async ({ page }) => {
    await loginAsMasterAdmin(page);
    await page.goto("/tugas-akhir/pendaftaran");
    await expect(page.getByRole("heading", { name: /Pendaftaran Seminar/ })).toBeVisible();
    for (const name of [/Menunggu/, /Lengkap/, /Perlu Perbaikan/]) {
      await expect(page.getByRole("tab", { name })).toBeVisible();
    }
  });
});
