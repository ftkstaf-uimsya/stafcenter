import { test, expect, type Page } from "@playwright/test";
import {
  buildAttentionItems,
  buildRecentActivity,
  getGreeting,
  groupActivityByDate,
  isLoanPastReturnTime,
} from "../src/lib/beranda/home-data";
import { parseShortcutIds, resolveShortcuts } from "../src/lib/beranda/shortcuts";
import { parseHelpSettings } from "../src/lib/bantuan/help-settings";
import { buildNavGroups, countGroupAlerts, getActiveGroupKey } from "../src/lib/navigation/nav-config";
import { INITIAL_BOOKINGS, INITIAL_MAINTENANCE_LOGS, INITIAL_OFFICE_KIT_LOANS } from "../src/lib/supabase/seed-data";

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
  await page.waitForURL(/\/beranda/, { timeout: 20_000 });
  await page.goto(path);
}

const PHONE = { width: 390, height: 844 };

test.describe("Beranda", () => {
  test("Alamat utama membuka Beranda dengan sapaan dan aksi cepat", async ({ page }) => {
    await openPage(page, "/");
    await expect(page).toHaveURL(/\/beranda$/);
    await expect(
      page.getByRole("heading", { level: 1, name: /Selamat (pagi|siang|sore|malam)/ })
    ).toBeVisible();

    await page.getByRole("group", { name: "Aksi Cepat" }).getByRole("button", { name: "Cari" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("Tombol Lebih Banyak membuka semua layanan dan diingat", async ({ page }) => {
    await openPage(page, "/beranda");
    const services = page.getByRole("region", { name: "Layanan" });
    await expect(services.getByRole("link").first()).toBeVisible();
    const toggle = services.getByRole("button", { name: /Lebih (Banyak|Sedikit)/ });
    test.skip((await toggle.count()) === 0, "Akun ini punya paling banyak 8 menu.");

    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(services.getByRole("link")).toHaveCount(7);
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(await services.getByRole("link").count()).toBeGreaterThan(8);

    await page.reload();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
  });

  test("Profil, Bantuan, dan Aktivitas terbuka", async ({ page }) => {
    await openPage(page, "/profil");
    await expect(page.getByRole("heading", { level: 1, name: "Profil & Bantuan" })).toBeVisible();
    await expect(page.getByText(/FTK UIMSYA versi \d+\.\d+\.\d+/)).toBeVisible();

    await page.getByRole("link", { name: /Pusat Bantuan/ }).click();
    await expect(page).toHaveURL(/\/bantuan$/);
    await expect(page.getByRole("heading", { level: 1, name: "Pusat Bantuan" })).toBeVisible();
    const answer = page.getByText(/Menu mengikuti izin akun Anda/);
    await expect(answer).toBeHidden();
    await page.getByText("Menu yang saya butuhkan tidak muncul, kenapa?").click();
    await expect(answer).toBeVisible();

    await page.goto("/aktivitas");
    await expect(page.getByRole("heading", { level: 1, name: "Aktivitas" })).toBeVisible();
    const filters = page.getByRole("group", { name: "Saring aktivitas" });
    await expect(filters.getByRole("button", { name: "Semua" })).toHaveAttribute("aria-pressed", "true");
    const maintenanceChip = filters.getByRole("button", { name: "Perbaikan" });
    if ((await maintenanceChip.count()) > 0) {
      await maintenanceChip.click();
      await expect(maintenanceChip).toHaveAttribute("aria-pressed", "true");
    }
  });

  test("API kontak bantuan menolak permintaan tanpa sesi", async ({ request }) => {
    expect((await request.get("/api/bantuan/settings")).status()).toBe(401);
    expect((await request.patch("/api/bantuan/settings", { data: {} })).status()).toBe(401);
  });
});

test.describe("Pintasan Beranda", () => {
  // Penyimpanan ditiru di browser agar pintasan akun sungguhan tidak berubah.
  async function mockShortcuts(page: Page, initial: string[]) {
    let saved = initial;
    await page.route("**/api/beranda/shortcuts", async (route) => {
      if (route.request().method() === "PUT") saved = route.request().postDataJSON().shortcuts;
      await route.fulfill({ json: { shortcuts: saved } });
    });
  }

  test("Mulai kosong, dipilih lewat Atur Pintasan, lalu dipindah dengan switch", async ({ page }) => {
    await mockShortcuts(page, []);
    await openPage(page, "/beranda");
    await expect(page.getByRole("heading", { name: "Aktivitas Terbaru" })).toHaveCount(0);
    const panel = page.getByRole("region", { name: "Pintasan" });
    await panel.getByRole("button", { name: "Atur Pintasan" }).click();

    const dialog = page.getByRole("dialog", { name: "Atur Pintasan Beranda" });
    const boxes = dialog.getByRole("checkbox");
    await expect(boxes.first()).toBeVisible();
    test.skip((await boxes.count()) < 5, "Akun ini punya kurang dari 5 halaman pintasan.");
    for (let i = 0; i < 4; i += 1) await boxes.nth(i).check();
    await expect(dialog.getByText("4/4")).toBeVisible();
    await expect(boxes.nth(4)).toBeDisabled();

    await dialog.getByRole("checkbox", { name: "Inventaris FTK" }).uncheck();
    await dialog.getByRole("checkbox", { name: "Rekap Perangkat" }).uncheck();
    await expect(boxes.nth(4)).toBeEnabled();
    await dialog.getByRole("button", { name: "Naikkan Jadwal Kuliah" }).click();
    await dialog.getByRole("button", { name: "Simpan" }).click();
    await expect(dialog).toHaveCount(0);

    const tabs = panel.getByRole("tablist", { name: "Pilih pintasan" }).getByRole("tab");
    await expect(tabs).toHaveText(["Jadwal Kuliah", "Pinjam Cepat"]);
    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");

    await tabs.nth(1).click();
    const loanPanel = panel.getByRole("tabpanel", { name: "Pinjam Cepat" });
    const search = loanPanel.getByRole("textbox").or(loanPanel.getByRole("searchbox")).last();
    await search.fill("uji pindah tab");
    await tabs.first().click();
    await expect(loanPanel).toBeHidden();
    await tabs.nth(1).click();
    await expect(search).toHaveValue("uji pindah tab");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page).toHaveURL(/\/beranda$/);

    await page.reload();
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await panel.getByRole("link", { name: "Buka Halaman Penuh" }).click();
    await expect(page).toHaveURL(/\/pinjam-cepat/);
  });

  test("Bisa diatur dari Profil dan galat server ditampilkan", async ({ page }) => {
    await page.route("**/api/beranda/shortcuts", (route) =>
      route.fulfill({ status: 503, json: { error: "Pintasan belum aktif: jalankan migrasi 022." } })
    );
    await openPage(page, "/profil");
    await expect(page.getByRole("link", { name: /Riwayat Aktivitas/ })).toHaveAttribute("href", "/aktivitas");
    await page.getByRole("button", { name: /Atur Pintasan Beranda/ }).click();
    await expect(page.getByRole("dialog").getByText(/jalankan migrasi 022/)).toBeVisible();
  });

  test("API pintasan menolak permintaan tanpa sesi", async ({ request }) => {
    expect((await request.get("/api/beranda/shortcuts")).status()).toBe(401);
    expect((await request.put("/api/beranda/shortcuts", { data: { shortcuts: [] } })).status()).toBe(401);
  });
});

test.describe("Navigasi grup mobile", () => {
  test.use({ viewport: PHONE });

  test("Grup membuka sheet, menu bersub-menu membuka akordeon, Escape menutup", async ({ page }) => {
    await openPage(page, "/beranda");
    const nav = page.getByRole("navigation", { name: "Navigasi Grup Menu" });
    await expect(nav.getByRole("link", { name: "Beranda" })).toHaveAttribute("aria-current", "page");
    const groupButton = nav.getByRole("button", { name: /^Sarpras/ });
    await expect(groupButton).toBeVisible();

    await groupButton.click();
    const sheet = page.getByRole("dialog", { name: "Operasional Sarpras" });
    await expect(sheet).toBeVisible();

    const parent = sheet.getByRole("button", { name: /Sirkulasi Invent/ });
    await expect(parent).toHaveAttribute("aria-expanded", "false");
    await parent.click();
    await expect(parent).toHaveAttribute("aria-expanded", "true");
    await expect(sheet.getByRole("link", { name: "Pinjam Cepat" })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(groupButton).toBeFocused();

    await groupButton.click();
    await parent.click();
    await sheet.getByRole("link", { name: "Pinjam Cepat" }).click();
    await expect(page).toHaveURL(/\/pinjam-cepat/);
    await expect(sheet).toHaveCount(0);
    await expect(groupButton).toHaveAttribute("aria-current", "true");

    // Parent yang memuat halaman aktif langsung terbuka.
    await groupButton.click();
    await expect(parent).toHaveAttribute("aria-expanded", "true");
    await sheet.getByRole("button", { name: /Tutup menu/ }).click();
    await expect(sheet).toHaveCount(0);
  });

  test("Lebih dari 6 item: navigasi bisa digeser sampai grup terakhir", async ({ page }) => {
    await openPage(page, "/beranda");
    const nav = page.getByRole("navigation", { name: "Navigasi Grup Menu" });
    const scroller = nav.getByRole("list");
    await expect(nav.getByRole("link", { name: "Beranda" })).toBeVisible();
    test.skip((await nav.getByRole("listitem").count()) <= 6, "Akun ini punya paling banyak 6 item.");

    const lastGroup = nav.getByRole("button").last();
    await expect(lastGroup).not.toBeInViewport({ ratio: 0.9 });
    await scroller.evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
    await expect(lastGroup).toBeInViewport({ ratio: 0.9 });
    // Halaman sendiri tidak boleh ikut bergeser ke samping.
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    ).toBe(true);
  });

  test("Navigasi grup tidak tampil di desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openPage(page, "/beranda");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Navigasi Grup Menu" })).toBeHidden();
  });
});

test.describe("Logika Beranda", () => {
  const at = (time: string) => new Date(`2026-11-10T${time}:00+07:00`);
  const allow = () => true;

  test("Sapaan mengikuti jam WIB", () => {
    expect(getGreeting(at("04:00"))).toBe("Selamat pagi");
    expect(getGreeting(at("11:00"))).toBe("Selamat siang");
    expect(getGreeting(at("15:00"))).toBe("Selamat sore");
    expect(getGreeting(at("18:00"))).toBe("Selamat malam");
    expect(getGreeting(at("00:30"))).toBe("Selamat malam");
  });

  test("Pinjaman terlambat dihitung dari tanggal dan jam kembali WIB", () => {
    const loan = {
      ...INITIAL_OFFICE_KIT_LOANS[0],
      status: "Dipinjam" as const,
      loan_date: "2026-11-10",
      expected_return_time: "10:30",
    };
    expect(isLoanPastReturnTime(loan, at("10:30"))).toBe(false);
    expect(isLoanPastReturnTime(loan, at("10:31"))).toBe(true);
    expect(isLoanPastReturnTime({ ...loan, loan_date: "2026-11-09", expected_return_time: "23:00" }, at("07:00"))).toBe(true);
    expect(isLoanPastReturnTime({ ...loan, status: "Dikembalikan" }, at("12:00"))).toBe(false);
  });

  test("Perlu Tindakan hanya memuat angka di atas nol yang diizinkan", () => {
    const counts = { openMaintenance: 2, pendingBookings: 0, overdueLoans: 1, pendingRegistrations: 3 };
    expect(buildAttentionItems({ ...counts, canAccessPage: allow }).map((i) => i.key)).toEqual([
      "pemeliharaan",
      "pinjaman",
      "pendaftaran",
    ]);
    expect(
      buildAttentionItems({ ...counts, canAccessPage: (key) => key === "ta-pendaftaran" }).map((i) => i.key)
    ).toEqual(["pendaftaran"]);
  });

  test("Aktivitas urut terbaru, dibatasi izin, dan dikelompokkan per tanggal", () => {
    const sources = {
      officeKitLoans: INITIAL_OFFICE_KIT_LOANS,
      bookings: INITIAL_BOOKINGS,
      maintenanceLogs: INITIAL_MAINTENANCE_LOGS,
    };
    const all = buildRecentActivity({ ...sources, canAccessPage: allow });
    expect(all).toHaveLength(
      INITIAL_OFFICE_KIT_LOANS.length + INITIAL_BOOKINGS.length + INITIAL_MAINTENANCE_LOGS.length
    );
    const times = all.map((item) => Date.parse(item.occurredAt));
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(groupActivityByDate(all).flatMap((group) => group.items)).toHaveLength(all.length);

    const onlyBookings = buildRecentActivity({ ...sources, canAccessPage: (key) => key === "peminjaman" });
    expect(new Set(onlyBookings.map((item) => item.kind))).toEqual(new Set(["reservasi"]));
    expect(buildRecentActivity({ ...sources, canAccessPage: allow, limit: 2 })).toHaveLength(2);
  });

  test("Pintasan divalidasi: maksimal 4, unik, dikenal, dan diizinkan", () => {
    const valid = ["jadwal-kuliah", "pinjam-cepat"];
    expect(parseShortcutIds(valid, allow)).toEqual({ ok: true, ids: valid });
    expect(parseShortcutIds([], allow).ok).toBe(true);
    expect(parseShortcutIds("jadwal-kuliah", allow).ok).toBe(false);
    expect(parseShortcutIds(["jadwal-kuliah", "jadwal-kuliah"], allow).ok).toBe(false);
    expect(parseShortcutIds(["tidak-ada"], allow).ok).toBe(false);
    expect(
      parseShortcutIds([...valid, "rekap-perangkat", "persetujuan-tte", "dashboard-sarpras"], allow).ok
    ).toBe(false);
    const onlyLoans = (key: string) => key === "peminjaman";
    expect(parseShortcutIds(valid, onlyLoans).ok).toBe(false);
    expect(resolveShortcuts(valid, onlyLoans).map(({ id }) => id)).toEqual(["pinjam-cepat"]);
  });

  test("Grup aktif dan jumlah badge grup", () => {
    const groups = buildNavGroups({
      canAccessPage: allow,
      isMasterAdmin: true,
      counts: {
        activeOfficeLoans: 1, pendingBookings: 2, openMaintenance: 3, lowStock: 0, damagedAssets: 0,
        rooms: 40, academicClasses: 9, lecturers: 9, courses: 9, campusOfficials: 9, campusUnits: 9,
        maintenanceVendors: 9, taPendaftaranMenunggu: 0,
      },
    });
    expect(getActiveGroupKey(groups, "/tugas-akhir/pendaftaran")).toBe("tugas-akhir");
    expect(getActiveGroupKey(groups, "/sarpras/ruangan")).toBe("data-master");
    expect(getActiveGroupKey(groups, "/beranda")).toBeNull();
    const alerts = Object.fromEntries(groups.map((group) => [group.key, countGroupAlerts(group)]));
    expect(alerts["sarpras"]).toBe(6);
    expect(alerts["data-master"]).toBe(0);
  });

  test("Kontak bantuan divalidasi dan kolom asing dibuang", () => {
    const valid = {
      contact_whatsapp: "0812-0000-0000",
      contact_phone: "0333-000000",
      contact_email: "admin.ftk@example.ac.id",
      office_hours: "Senin–Jumat 08.00–15.00 WIB",
    };
    expect(parseHelpSettings({ ...valid, id: 99 })).toEqual({ ok: true, data: valid });
    expect(parseHelpSettings({}).ok).toBe(true);
    expect(parseHelpSettings({ ...valid, contact_whatsapp: "abc" }).ok).toBe(false);
    expect(parseHelpSettings({ ...valid, contact_phone: "12" }).ok).toBe(false);
    expect(parseHelpSettings({ ...valid, contact_email: "bukan-email" }).ok).toBe(false);
  });
});
