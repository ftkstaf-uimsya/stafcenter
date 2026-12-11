import { test, expect, type Page } from "@playwright/test";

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

test.describe("Shell & Pola Halaman (Redesign Phase 10)", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem("ui-shell-spec")) {
        localStorage.removeItem("ftkuimsya.sidebar.closedSections");
        localStorage.removeItem("ftkuimsya.sidebar.collapsed");
        sessionStorage.setItem("ui-shell-spec", "1");
      }
    });
  });

  test("Header halaman menampilkan breadcrumb, judul, dan tab berangka", async ({
    page,
  }) => {
    await openPage(page, "/sarpras/referensi");

    await expect(
      page.getByRole("heading", { level: 1, name: "Master Referensi & Klasifikasi" })
    ).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Breadcrumb" })
    ).toContainText("Data Master");

    const firstTab = page.getByRole("tab", { name: /Kategori Aset \(\d+\)/ });
    await expect(firstTab).toHaveAttribute("aria-selected", "true");
    await firstTab.focus();
    await page.keyboard.press("ArrowRight");
    await expect(
      page.getByRole("tab", { name: /Sumber Dana \(\d+\)/ })
    ).toHaveAttribute("aria-selected", "true");
    // Saat tabel kosong, tombol yang sama juga tampil di dalam tabel
    await expect(
      page.getByRole("button", { name: /Tambah Sumber Dana/ }).first()
    ).toBeVisible();
  });

  test("Grup sidebar bisa dilipat dan statusnya diingat", async ({ page }) => {
    await openPage(page, "/sarpras/referensi");
    const sidebar = page.getByRole("complementary", {
      name: "Navigasi Utama FTK UIMSYA",
    });
    const groupToggle = sidebar.getByRole("button", { name: /^Tugas Akhir/ });
    // Grup sidebar baru dirender setelah sesi dimuat; tunggu dulu agar tes tidak salah dilewati
    await expect(
      sidebar.getByRole("button", { name: /^Data Master/ })
    ).toBeVisible();
    test.skip(
      (await groupToggle.count()) === 0,
      "Akun ini tidak punya akses menu Tugas Akhir."
    );

    await expect(groupToggle).toHaveAttribute("aria-expanded", "true");
    await groupToggle.click();
    await expect(groupToggle).toHaveAttribute("aria-expanded", "false");
    await expect(sidebar.getByRole("link", { name: /^Pendaftaran/ })).toHaveCount(0);

    await page.reload();
    await expect(
      sidebar.getByRole("button", { name: /^Tugas Akhir/ })
    ).toHaveAttribute("aria-expanded", "false");

    await sidebar.getByRole("button", { name: /^Tugas Akhir/ }).click();
    await expect(sidebar.getByRole("link", { name: /^Pendaftaran/ })).toBeVisible();
  });

  test("Sidebar bisa diciutkan menjadi ikon dan diingat setelah muat ulang", async ({
    page,
  }) => {
    await openPage(page, "/sarpras/referensi");
    await page.getByRole("button", { name: "Ciutkan sidebar navigasi" }).click();
    await expect(
      page.getByRole("button", { name: "Perluas sidebar navigasi" })
    ).toBeVisible();

    await page.reload();
    const expandButton = page.getByRole("button", {
      name: "Perluas sidebar navigasi",
    });
    await expect(expandButton).toBeVisible();
    await expandButton.click();
    await expect(
      page.getByRole("button", { name: "Ciutkan sidebar navigasi" })
    ).toBeVisible();
  });

  test("Menu akun memuat sakelar tema dan tertutup dengan Escape", async ({
    page,
  }) => {
    await openPage(page, "/sarpras/referensi");
    const trigger = page.getByRole("button", { name: "Buka menu akun" });
    await trigger.click();

    const menu = page.getByRole("menu", { name: "Menu akun" });
    await expect(menu).toBeVisible();
    const isDark = await page.evaluate(() =>
      document.documentElement.classList.contains("dark")
    );
    await menu.getByRole("menuitem", { name: /Aktifkan Tema/ }).click();
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.classList.contains("dark"))
      )
      .toBe(!isDark);
    await menu.getByRole("menuitem", { name: /Aktifkan Tema/ }).click();

    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
});
