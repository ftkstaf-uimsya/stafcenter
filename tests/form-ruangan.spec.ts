import { test, expect, type Page } from "@playwright/test";
import { defaultBookingEnd, roundDownToFiveMinutes } from "../src/lib/sarpras/booking-time";

// Mode data seed (tanpa Supabase) tidak meminta login; mode live memakai akun dari variabel lingkungan.
async function openPage(page: Page, path: string) {
  await page.goto(path);
  if (!page.url().includes("/login")) return;

  const username = process.env.E2E_USERNAME;
  const password = process.env.E2E_PASSWORD;
  test.skip(
    !username || !password,
    "Set E2E_USERNAME dan E2E_PASSWORD untuk menguji mode Supabase live."
  );
  await page.getByLabel("Username *").fill(username ?? "");
  await page.getByLabel("Kata Sandi *").fill(password ?? "");
  await page.getByRole("button", { name: /Masuk/i }).click();
  await page.waitForURL(/\/(beranda|sarpras|tugas-akhir)/, { timeout: 20_000 });
  await page.goto(path);
}

async function chooseFirstClass(page: Page, scope: ReturnType<Page["getByRole"]>) {
  await scope.getByLabel(/Pilih Kelas Mahasiswa/).click();
  await page.getByRole("option").first().click();
}


test.describe("Form Ruangan bertahap (Non-Destruktif)", () => {
  // Dikunci agar tes tidak gagal saat dijalankan menjelang tengah malam WIB.
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-11-10T09:43:00+07:00"));
  });

  test("Pinjam Cepat: langkah muncul bertahap dan jam terisi otomatis", async ({ page }) => {
    await openPage(page, "/sarpras/sirkulasi-invent/pinjam-cepat?mode=fasilitas");
    const form = page.getByRole("region", { name: "Form Pinjamkan Ruangan ke Kelas" });
    await expect(form.getByRole("heading", { name: "Pinjamkan Ruangan ke Kelas" })).toBeVisible();
    const borrower = form.getByLabel("Nama Lengkap Peminjam *");
    const activity = form.getByLabel("Nama Kegiatan / Acara *");
    const start = form.getByLabel("Jam Mulai *");
    const end = form.getByLabel("Jam Selesai *");
    const submit = form.getByRole("button", { name: "Validasi & Simpan Reservasi" });

    await expect(borrower).toHaveCount(0);
    await expect(start).toHaveCount(0);
    await expect(submit).toHaveCount(0);

    await chooseFirstClass(page, form);
    await expect(borrower).not.toHaveValue("");
    await expect(activity).toBeFocused();
    await expect(start).toHaveCount(0);

    await activity.fill("Uji langkah bertahap");
    await expect(start).toHaveValue("09:40");
    await expect(end).toHaveValue("11:40");
    await expect(submit).toBeVisible();

    // Jam selesai mengikuti jam mulai sampai staf mengubahnya sendiri.
    await start.fill("14:00");
    await expect(end).toHaveValue("16:00");
    await end.fill("15:30");
    await start.fill("14:30");
    await expect(end).toHaveValue("15:30");

    await form.getByRole("button", { name: "Reset Form" }).click();
    await expect(borrower).toHaveCount(0);
    await expect(submit).toHaveCount(0);
  });

  test("Modal Peminjaman & Reservasi memakai langkah yang sama", async ({ page }) => {
    await openPage(page, "/sarpras/peminjaman");
    await page.getByRole("button", { name: /Ajukan|Reservasi Baru|Peminjaman Baru/ }).first().click();
    const dialog = page.getByRole("dialog", { name: /Form Pengajuan Peminjaman/ });
    await expect(dialog.getByLabel("Nama Kegiatan / Acara *")).toHaveCount(0);
    await chooseFirstClass(page, dialog);
    await dialog.getByLabel("Nama Kegiatan / Acara *").fill("Uji modal");
    await expect(dialog.getByLabel("Jam Mulai *")).toHaveValue("09:40");
    await dialog.getByRole("button", { name: "Batal" }).click();
    await expect(dialog).toHaveCount(0);
  });
});

test("Jam reservasi: dibulatkan 5 menit dan berakhir paling lambat 23:59", () => {
  expect(roundDownToFiveMinutes("09:43")).toBe("09:40");
  expect(roundDownToFiveMinutes("00:04")).toBe("00:00");
  expect(defaultBookingEnd("09:40")).toBe("11:40");
  expect(defaultBookingEnd("23:10")).toBe("23:59");
  expect(defaultBookingEnd("23:55")).toBe("23:59");
});
