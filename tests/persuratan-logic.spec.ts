import { test, expect } from "@playwright/test";
import ExcelJS from "exceljs";
import { PDFDocument } from "pdf-lib";
import { stampQrIntoPdf } from "../src/lib/persuratan/pdf-stamp";
import { parseMergeWorkbook } from "../src/lib/persuratan/excel";
import {
  formatNomorAgenda,
  formatNomorSurat,
  formatNoUrut,
  formatTanggalIndonesia,
  toRomanMonth,
} from "../src/lib/persuratan/numbering";
import {
  applyTemplateVariables,
  extractTemplateVariables,
  findMissingVariables,
  normalizeVariableName,
  PAGE_BREAK_MARKER,
  splitSuratPages,
} from "../src/lib/persuratan/template";
import { canTransition } from "../src/lib/persuratan/status";
import {
  buildVerificationUrl,
  generateVerificationToken,
  isVerificationToken,
  parseScanInput,
} from "../src/lib/persuratan/verification";

const FORMAT_FTK = "51.2.12/{NO_URUT}/UIMSYA/FTK/{KODE}/{BULAN_ROMAWI}/{TAHUN}";

test.describe("Persuratan: logika murni", () => {
  test("nomor surat batch mengikuti pola SURAT OBSERVASI FTK 2026", () => {
    expect(
      formatNomorSurat(FORMAT_FTK, { noUrut: formatNoUrut(188, 10), kode: "B.7", tanggalIso: "2026-12-05" })
    ).toBe("51.2.12/188.10/UIMSYA/FTK/B.7/XII/2026");
  });

  test("surat tunggal tanpa sub-nomor", () => {
    expect(formatNoUrut(189, null)).toBe("189");
    expect(formatNomorSurat(FORMAT_FTK, { noUrut: "189", kode: "B.7", tanggalIso: "2026-01-31" })).toBe(
      "51.2.12/189/UIMSYA/FTK/B.7/I/2026"
    );
  });

  test("format tanpa {NO_URUT} ditolak", () => {
    expect(() => formatNomorSurat("FTK/{TAHUN}", { noUrut: "1", kode: "A", tanggalIso: "2026-01-01" })).toThrow();
  });

  test("bulan romawi, tanggal Indonesia, dan nomor agenda", () => {
    expect(toRomanMonth(4)).toBe("IV");
    expect(toRomanMonth(9)).toBe("IX");
    expect(formatTanggalIndonesia("2026-12-05")).toBe("05 Desember 2026");
    expect(formatNomorAgenda(7, "2026-03-02")).toBe("AGD/007/III/2026");
  });

  test("variabel template: normalisasi judul kolom Excel dan pengisian", () => {
    expect(normalizeVariableName("tanggal penelitian")).toBe("TANGGAL_PENELITIAN");
    const isi = "Kepada Yth. {{KEPADA}}\nNama: {{NAMA}} ({{NIM}})";
    expect(extractTemplateVariables(isi)).toEqual(["KEPADA", "NAMA", "NIM"]);
    const values = { KEPADA: "", NAMA: "Siti", NIM: "123" };
    expect(applyTemplateVariables(isi, values)).toBe("Kepada Yth. {{KEPADA}}\nNama: Siti (123)");
    expect(findMissingVariables(isi, values)).toEqual(["KEPADA"]);
  });

  test("pemisah halaman", () => {
    expect(splitSuratPages(`Halaman satu\n${PAGE_BREAK_MARKER}\nHalaman dua`)).toEqual(["Halaman satu", "Halaman dua"]);
  });

  test("alur status: surat terbit terkunci", () => {
    expect(canTransition("draft", "submit")).toBe(true);
    expect(canTransition("terbit", "update")).toBe(false);
    expect(canTransition("terbit", "delete")).toBe(false);
    expect(canTransition("menunggu_ttd", "approve")).toBe(true);
    expect(canTransition("draft", "approve")).toBe(false);
    expect(canTransition("terbit", "revoke")).toBe(true);
    expect(canTransition("dicabut", "create_revision")).toBe(true);
  });

  test("token verifikasi dan pembacaan hasil scan", () => {
    const token = generateVerificationToken();
    expect(isVerificationToken(token)).toBe(true);
    const url = buildVerificationUrl(token, "https://contoh.test");
    expect(url).toBe(`https://contoh.test/verifikasi-surat/${token}`);
    expect(parseScanInput(url)).toEqual({ kind: "token", value: token });
    expect(parseScanInput(token.toLowerCase())).toEqual({ kind: "token", value: token });
    expect(parseScanInput("51.2.12/188.10/UIMSYA/FTK/B.7/XII/2026")).toEqual({
      kind: "nomor",
      value: "51.2.12/188.10/UIMSYA/FTK/B.7/XII/2026",
    });
    expect(parseScanInput("   ")).toBeNull();
  });

  test("Excel mail merge: judul kolom jadi variabel, tanggal tidak bergeser, baris kosong dilewati", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("semua");
    sheet.addRow(["NO SURAT", "NAMA", "TANGGAL PENELITIAN", "KEPADA"]);
    sheet.addRow([1, "Siti Aminah", new Date(Date.UTC(2026, 11, 5)), "Kepala SMPN 1"]);
    sheet.addRow([]);
    sheet.addRow([2, "Ahmad", "7 Januari 2027", null]);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    const parsed = await parseMergeWorkbook(buffer);
    expect(parsed.headers).toEqual(["NO_SURAT", "NAMA", "TANGGAL_PENELITIAN", "KEPADA"]);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0].TANGGAL_PENELITIAN).toBe("05 Desember 2026");
    expect(parsed.rows[1].KEPADA).toBe("");
  });

  test("QR dibubuhkan ke PDF unggahan tanpa mengubah jumlah halaman", async () => {
    const source = await PDFDocument.create();
    source.addPage([595.28, 841.89]);
    source.addPage([595.28, 841.89]);
    const stamped = await stampQrIntoPdf(
      await source.save(),
      "https://contoh.test/verifikasi-surat/SRT-ABCD-EFGH-JKLM",
      "SRT-ABCD-EFGH-JKLM",
      { page: 2, x_percent: 70, y_percent: 80, size_mm: 28 }
    );
    const result = await PDFDocument.load(stamped);
    expect(result.getPageCount()).toBe(2);
    expect(stamped.length).toBeGreaterThan((await source.save()).length);
  });
});
