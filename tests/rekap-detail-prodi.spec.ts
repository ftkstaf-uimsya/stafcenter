import { test, expect } from "@playwright/test";
import { filterByCompletion, rowsForProdi } from "../src/lib/rekap-perangkat/perangkat";
import type { PerangkatRow, RekapPerangkatData } from "../src/types/rekap-perangkat";

const makeRow = (id: string, overrides: Partial<PerangkatRow> = {}): PerangkatRow => ({
  id,
  course_id: id,
  course_name: `Makul ${id}`,
  prodi: "PAI",
  semester: 1,
  sks: 2,
  lecturer_id: "dosen-1",
  lecturer_name: "Dosen Uji",
  lecturer_phone: null,
  is_required: true,
  note: null,
  in_schedule: true,
  documents: {},
  ...overrides,
});

const DOCS = Object.fromEntries(
  (["rps", "rtm", "kontrak", "uts", "uas"] as const).map((doc) => [
    doc,
    { id: doc, doc_type: doc, file_name: null, file_mime: null, file_size: null, submitted_on: "2026-11-10", recorded_by: null },
  ])
) as PerangkatRow["documents"];

const ROWS = [
  makeRow("Belum", { documents: { rps: DOCS.rps } }),
  makeRow("Lengkap", { documents: DOCS, semester: 3 }),
  makeRow("Opsional", { is_required: false, lecturer_id: null, lecturer_name: null }),
  makeRow("Lain", { prodi: "MPI" }),
];

test("Baris detail prodi disaring menurut prodi dan kelengkapan", () => {
  const pai = rowsForProdi(ROWS, "PAI");
  expect(pai.map((r) => r.id)).toEqual(["Belum", "Opsional", "Lengkap"]);
  expect(rowsForProdi(ROWS, "FTK")).toHaveLength(4);
  expect(filterByCompletion(pai, "belum").map((r) => r.id)).toEqual(["Belum"]);
  expect(filterByCompletion(pai, "lengkap").map((r) => r.id)).toEqual(["Lengkap"]);
  expect(filterByCompletion(pai, "tidak-wajib").map((r) => r.id)).toEqual(["Opsional"]);
});

test("Klik baris prodi membuka detail, lalu makul membuka dokumennya", async ({ page, context, baseURL }) => {
  test.skip(!/localhost|127\.0\.0\.1/.test(baseURL ?? ""), "Hanya untuk server lokal.");

  // Semua API ditiru, jadi tidak ada data sungguhan yang dibaca atau diubah.
  const staff = {
    id: "00000000-0000-0000-0000-000000000001",
    username: "uji",
    fullName: "Staf Uji",
    email: "uji@example.test",
    role: "master_admin",
    allowedPages: [],
  };
  const payload = Buffer.from(JSON.stringify({ ...staff, exp: Date.now() + 3_600_000 })).toString("base64url");
  await context.addCookies([{ name: "ftkuimsya_session", value: `${payload}.uji`, url: baseURL ?? "" }]);
  const data: RekapPerangkatData = { periods: ["2026/2027-GANJIL"], activePeriod: "2026/2027-GANJIL", rows: ROWS, pendingSync: 0 };
  await page.route("**/api/**", (route) => route.fulfill({ status: 503, json: { error: "Ditiru oleh tes." } }));
  await page.route("**/api/auth/session", (route) => route.fulfill({ json: { user: staff, serverConfigured: true } }));
  await page.route("**/api/rekap-perangkat/data*", (route) => route.fulfill({ json: data }));

  await page.goto("/rekap-perangkat");
  const prodiCell = page.getByRole("cell", { name: "PAI", exact: true });
  const seedNotice = page.getByText(/Mode data seed tidak didukung/);
  await expect(prodiCell.or(seedNotice)).toBeVisible();
  test.skip(await seedNotice.isVisible(), "Rekap Perangkat tidak mendukung mode data seed.");

  await prodiCell.click();
  const dialog = page.getByRole("dialog", { name: "Detail Prodi PAI" });
  const courses = dialog.getByRole("list", { name: "Daftar mata kuliah" }).getByRole("button");
  await expect(courses).toHaveCount(3);
  await dialog.getByRole("button", { name: /^Belum Lengkap/ }).click();
  await expect(courses).toHaveCount(1);
  await expect(courses.first()).toContainText("Kontrak Kuliah belum");

  await courses.first().click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("dialog")).toContainText("Makul Belum");
});
