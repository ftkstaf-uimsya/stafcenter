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

test.describe("Akademik: Jadwal Kuliah (Non-Destruktif)", () => {
  test("Halaman jadwal wajib login dan API menolak tanpa sesi", async ({ page, request, baseURL }) => {
    await page.goto("/akademik/jadwal-kuliah");
    await expect(page).toHaveURL(/\/login/);

    expect((await request.get("/api/akademik/data")).status()).toBe(401);
    expect((await request.get("/api/akademik/template")).status()).toBe(401);
    const res = await request.post("/api/akademik/mutate", {
      headers: { Origin: baseURL ?? "", "Content-Type": "application/json" },
      data: { action: "delete_schedule", id: "00000000-0000-0000-0000-000000000000" },
    });
    expect(res.status()).toBe(401);
  });

  test("API mutasi jadwal menolak permintaan lintas situs", async ({ request }) => {
    const res = await request.post("/api/akademik/mutate", {
      headers: { Origin: "https://contoh-situs-lain.test", "Content-Type": "application/json" },
      data: { action: "delete_schedule", id: "00000000-0000-0000-0000-000000000000" },
    });
    expect([401, 403]).toContain(res.status());
  });

  test("Master Admin melihat grup Akademik dan bisa mengunduh templat impor", async ({ page }) => {
    await loginAsMasterAdmin(page);
    await page.getByRole("link", { name: /Jadwal Kuliah|Jadwal/ }).first().click();
    await expect(page).toHaveURL(/\/akademik\/jadwal-kuliah/);
    await expect(
      page.getByRole("heading", { name: /Jadwal Kuliah|Gagal Memuat Jadwal Kuliah/ }).first()
    ).toBeVisible();

    const template = await page.request.get("/api/akademik/template");
    expect(template.status()).toBe(200);
    expect(template.headers()["content-type"]).toContain("spreadsheetml");
  });

  test("Tab cara baca jadwal tersedia setelah data dimuat", async ({ page }) => {
    await loginAsMasterAdmin(page);
    await page.goto("/akademik/jadwal-kuliah");
    const failed = page.getByRole("heading", { name: "Gagal Memuat Jadwal Kuliah" });
    const tabs = page.getByRole("tab", { name: /Per Kelas/ });
    await expect(failed.or(tabs)).toBeVisible();
    test.skip(await failed.isVisible(), "Tabel jadwal belum ada di database (migrasi 015 belum dijalankan).");
    for (const name of [/Per Hari/, /Per Kelas/, /Per Dosen/, /Per Ruang/, /Ruang Kosong/]) {
      await expect(page.getByRole("tab", { name })).toBeVisible();
    }
    const days = page.getByRole("group", { name: "Pilih hari" });
    await days.getByRole("button", { name: "Semua" }).click();
    await expect(days.getByRole("button", { name: "Senin" })).toHaveAttribute("aria-pressed", "true");
    await expect(days.getByRole("button", { name: "Sabtu" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("tab", { name: /Per Hari/ }).click();
    await expect(days.getByRole("button", { pressed: true })).toHaveCount(1);

    await page.getByRole("tab", { name: /Per Kelas/ }).click();
    await page.getByRole("button", { name: "Kelas", exact: true }).click();
    const classList = page.getByRole("listbox", { name: "Kelas" });
    await page.getByRole("button", { name: "Pilih Semua" }).click();
    const optionCount = await classList.getByRole("option").count();
    await expect(classList.getByRole("option", { selected: true })).toHaveCount(optionCount);
    await expect(page.getByRole("region", { name: "Ringkasan kelas ditampilkan" })).toBeVisible();
    await page.getByRole("button", { name: "Kosongkan" }).click();
    await expect(page.getByText("Pilih minimal satu kelas untuk melihat jadwalnya.")).toBeVisible();
    await expect(page.getByRole("region", { name: "Ringkasan kelas ditampilkan" })).toHaveCount(0);
    await page.keyboard.press("Escape");

    await page.getByRole("tab", { name: /Per Hari/ }).click();
    await expect(page.getByRole("button", { name: "Ekspor PDF" })).toBeVisible();

    await page.getByLabel("Cari Jadwal").fill("kata-yang-tidak-ada");
    await expect(page.getByRole("status").filter({ hasText: "0 sesi" })).toBeVisible();
    await page.getByLabel("Cari Jadwal").fill("");
    await page.getByRole("tab", { name: /Ruang Kosong/ }).click();
    await expect(page.getByText(/dari \d+ ruang kosong/)).toBeVisible();

    await page.getByRole("button", { name: "Impor Excel" }).click();
    await expect(page.getByRole("dialog", { name: "Impor Jadwal dari Excel" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Unduh Templat" })).toBeVisible();
  });
});
