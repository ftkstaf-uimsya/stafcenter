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

test.describe("Persuratan (Non-Destruktif)", () => {
  test("Halaman verifikasi publik menolak kode QR tidak dikenal tanpa login", async ({ page }) => {
    await page.goto("/verifikasi-surat/BUKAN-KODE-SURAT");
    await expect(page.getByRole("heading", { name: "Surat Tidak Ditemukan" })).toBeVisible();
    await expect(page).toHaveURL(/\/verifikasi-surat\//);
  });

  test("Halaman verifikasi publik memeriksa token berformat sah ke database", async ({ page }) => {
    await page.goto("/verifikasi-surat/SRT-ZZZZ-ZZZZ-ZZZZ");
    await expect(page.getByRole("heading", { name: "Surat Tidak Ditemukan" })).toBeVisible();
  });

  test("Menu Persuratan wajib login dan API mutasi menolak tanpa sesi", async ({ page, request, baseURL }) => {
    await page.goto("/tata-usaha/persuratan/surat-keluar");
    await expect(page).toHaveURL(/\/login/);
    const res = await request.post("/api/persuratan/mutate", {
      headers: { Origin: baseURL ?? "", "Content-Type": "application/json" },
      data: { action: "submit_surat", ids: [] },
    });
    expect(res.status()).toBe(401);
  });

  test("Master Admin melihat grup Tata Usaha dan Pusat Kendali Persuratan", async ({ page }) => {
    await loginAsMasterAdmin(page);
    await page.goto("/tata-usaha/persuratan");
    await expect(page.getByRole("heading", { name: "Pusat Kendali Persuratan" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Scan QR Surat" })).toBeVisible();
    await page.getByLabel("Kode QR atau nomor surat").fill("SRT-ZZZZ-ZZZZ-ZZZZ");
    await page.getByRole("button", { name: "Periksa" }).click();
    await expect(page.getByText(/Tidak ada surat untuk/)).toBeVisible();
  });

  test("Template & Penomoran menampilkan empat bagian dan contoh nomor", async ({ page }) => {
    await loginAsMasterAdmin(page);
    await page.goto("/tata-usaha/persuratan/template");
    for (const name of ["Klasifikasi", "Template", "Kop & Penomoran", "Penandatangan"]) {
      await expect(page.getByRole("tab", { name: new RegExp(name) })).toBeVisible();
    }
    await page.getByRole("tab", { name: /Kop & Penomoran/ }).click();
    await expect(page.getByText("Contoh hasil:")).toBeVisible();
  });

  test("Surat Keluar menampilkan filter status dan tombol pembuatan surat", async ({ page }) => {
    await loginAsMasterAdmin(page);
    await page.goto("/tata-usaha/persuratan/surat-keluar");
    await expect(page.getByRole("heading", { name: "Surat Keluar" })).toBeVisible();
    await expect(page.getByRole("tab", { name: /Menunggu TTE/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Surat Massal Excel/ })).toBeVisible();
  });
});
