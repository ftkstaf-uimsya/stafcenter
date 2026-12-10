# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: persuratan.spec.ts >> Persuratan (Non-Destruktif) >> Halaman verifikasi publik memeriksa token berformat sah ke database
- Location: tests\persuratan.spec.ts:24:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('heading', { name: 'Surat Tidak Ditemukan' })
Expected: visible
Timeout: 10000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('heading', { name: 'Surat Tidak Ditemukan' }) with timeout 10000ms
  - waiting for getByRole('heading', { name: 'Surat Tidak Ditemukan' })

```

```yaml
- main:
  - paragraph: STAFCENTER • VERIFIKASI SURAT
  - heading "Pemeriksaan Keaslian Surat Elektronik" [level=1]
  - heading "Layanan verifikasi belum tersedia" [level=2]
  - paragraph: Sistem verifikasi sedang tidak dapat diakses. Coba lagi beberapa saat lagi.
  - paragraph: Tanda tangan pada surat ini berupa QR tanda tangan elektronik tidak tersertifikasi yang diverifikasi oleh sistem StafCenter fakultas. Cocokkan nomor, tanggal, dan perihal di halaman ini dengan surat yang Anda pegang.
- alert
```

# Test source

```ts
  1  | import { test, expect, type Page } from "@playwright/test";
  2  | 
  3  | async function loginAsMasterAdmin(page: Page) {
  4  |   const username = process.env.E2E_USERNAME;
  5  |   const password = process.env.E2E_PASSWORD;
  6  |   test.skip(
  7  |     !username || !password,
  8  |     "Set E2E_USERNAME dan E2E_PASSWORD (akun Master Admin) sebelum menjalankan tes."
  9  |   );
  10 |   await page.goto("/login");
  11 |   await page.getByLabel("Username *").fill(username ?? "");
  12 |   await page.getByLabel("Kata Sandi *").fill(password ?? "");
  13 |   await page.getByRole("button", { name: /Masuk ke StafCenter|Masuk/i }).click();
  14 |   await page.waitForURL(/\/(sarpras|tugas-akhir)/, { timeout: 20_000 });
  15 | }
  16 | 
  17 | test.describe("Persuratan (Non-Destruktif)", () => {
  18 |   test("Halaman verifikasi publik menolak kode QR tidak dikenal tanpa login", async ({ page }) => {
  19 |     await page.goto("/verifikasi-surat/BUKAN-KODE-SURAT");
  20 |     await expect(page.getByRole("heading", { name: "Surat Tidak Ditemukan" })).toBeVisible();
  21 |     await expect(page).toHaveURL(/\/verifikasi-surat\//);
  22 |   });
  23 | 
  24 |   test("Halaman verifikasi publik memeriksa token berformat sah ke database", async ({ page }) => {
  25 |     await page.goto("/verifikasi-surat/SRT-ZZZZ-ZZZZ-ZZZZ");
> 26 |     await expect(page.getByRole("heading", { name: "Surat Tidak Ditemukan" })).toBeVisible();
     |                                                                                ^ Error: expect(locator).toBeVisible() failed
  27 |   });
  28 | 
  29 |   test("Menu Persuratan wajib login dan API mutasi menolak tanpa sesi", async ({ page, request, baseURL }) => {
  30 |     await page.goto("/tata-usaha/persuratan/surat-keluar");
  31 |     await expect(page).toHaveURL(/\/login/);
  32 |     const res = await request.post("/api/persuratan/mutate", {
  33 |       headers: { Origin: baseURL ?? "", "Content-Type": "application/json" },
  34 |       data: { action: "submit_surat", ids: [] },
  35 |     });
  36 |     expect(res.status()).toBe(401);
  37 |   });
  38 | 
  39 |   test("Master Admin melihat grup Tata Usaha dan Pusat Kendali Persuratan", async ({ page }) => {
  40 |     await loginAsMasterAdmin(page);
  41 |     await page.goto("/tata-usaha/persuratan");
  42 |     await expect(page.getByRole("heading", { name: "Pusat Kendali Persuratan" })).toBeVisible();
  43 |     await expect(page.getByRole("heading", { name: "Scan QR Surat" })).toBeVisible();
  44 |     await page.getByLabel("Kode QR atau nomor surat").fill("SRT-ZZZZ-ZZZZ-ZZZZ");
  45 |     await page.getByRole("button", { name: "Periksa" }).click();
  46 |     await expect(page.getByText(/Tidak ada surat untuk/)).toBeVisible();
  47 |   });
  48 | 
  49 |   test("Template & Penomoran menampilkan empat bagian dan contoh nomor", async ({ page }) => {
  50 |     await loginAsMasterAdmin(page);
  51 |     await page.goto("/tata-usaha/persuratan/template");
  52 |     for (const name of ["Klasifikasi", "Template", "Kop & Penomoran", "Penandatangan"]) {
  53 |       await expect(page.getByRole("tab", { name: new RegExp(name) })).toBeVisible();
  54 |     }
  55 |     await page.getByRole("tab", { name: /Kop & Penomoran/ }).click();
  56 |     await expect(page.getByText("Contoh hasil:")).toBeVisible();
  57 |   });
  58 | 
  59 |   test("Surat Keluar menampilkan filter status dan tombol pembuatan surat", async ({ page }) => {
  60 |     await loginAsMasterAdmin(page);
  61 |     await page.goto("/tata-usaha/persuratan/surat-keluar");
  62 |     await expect(page.getByRole("heading", { name: "Surat Keluar" })).toBeVisible();
  63 |     await expect(page.getByRole("tab", { name: /Menunggu TTE/ })).toBeVisible();
  64 |     await expect(page.getByRole("button", { name: /Surat Massal Excel/ })).toBeVisible();
  65 |   });
  66 | });
  67 | 
```