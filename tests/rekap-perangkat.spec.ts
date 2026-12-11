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

test.describe("Rekap Perangkat (Non-Destruktif)", () => {
  test("Halaman wajib login dan API menolak tanpa sesi", async ({ page, request, baseURL }) => {
    await page.goto("/rekap-perangkat/checklist");
    await expect(page).toHaveURL(/\/login/);

    expect((await request.get("/api/rekap-perangkat/data")).status()).toBe(401);
    expect((await request.get(`/api/rekap-perangkat/file/${ZERO_UUID}`)).status()).toBe(401);
    const res = await request.post("/api/rekap-perangkat/mutate", {
      headers: { Origin: baseURL ?? "", "Content-Type": "application/json" },
      data: { action: "mark_document", id: ZERO_UUID, doc_type: "rps" },
    });
    expect(res.status()).toBe(401);
  });

  test("API mutasi menolak permintaan lintas situs", async ({ request }) => {
    const res = await request.post("/api/rekap-perangkat/mutate", {
      headers: { Origin: "https://contoh-situs-lain.test", "Content-Type": "application/json" },
      data: { action: "mark_document", id: ZERO_UUID, doc_type: "rps" },
    });
    expect([401, 403]).toContain(res.status());
  });

  test("Master Admin melihat grup Rekap Perangkat dan ketiga halamannya", async ({ page }) => {
    await loginAsMasterAdmin(page);
    await page.getByRole("link", { name: /Checklist Dokumen|Checklist/ }).first().click();
    await expect(page).toHaveURL(/\/rekap-perangkat\/checklist/);
    await expect(
      page.getByRole("heading", { name: /Checklist Dokumen|Gagal Memuat Rekap Perangkat/ }).first()
    ).toBeVisible();

    for (const [path, heading] of [
      ["/rekap-perangkat", /Ringkasan Rekap Perangkat|Gagal Memuat Rekap Perangkat/],
      ["/rekap-perangkat/dosen", /Rekap per Dosen|Gagal Memuat Rekap Perangkat/],
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: heading }).first()).toBeVisible();
    }
  });

  test("Validasi server: aksi & jenis dokumen tidak dikenal ditolak", async ({ page, baseURL }) => {
    await loginAsMasterAdmin(page);
    const unknownAction = await page.request.post("/api/rekap-perangkat/mutate", {
      headers: { Origin: baseURL ?? "", "Content-Type": "application/json" },
      data: { action: "hapus_semua" },
    });
    expect(unknownAction.status()).toBe(400);

    const badDoc = await page.request.post("/api/rekap-perangkat/mutate", {
      headers: { Origin: baseURL ?? "", "Content-Type": "application/json" },
      data: { action: "mark_document", id: ZERO_UUID, doc_type: "skripsi" },
    });
    expect(badDoc.status()).toBe(400);

    const badPeriod = await page.request.get("/api/rekap-perangkat/export?period=bukan-periode");
    expect(badPeriod.status()).toBe(400);
  });
});
