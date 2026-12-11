import ExcelJS from "exceljs";
import { styleHeader } from "@/lib/rekap-perangkat/excel";
import {
  KATEGORI_LABELS,
  KIND_LABELS,
  STATUS_LABELS,
  buildRekap,
  byName,
  formatDuration,
  jakartaTime,
  monthRange,
  type RekapRow,
} from "@/lib/absensi/rekap";
import type { AbsensiCatatan, AbsensiPeserta, AbsensiSettings } from "@/types/absensi";

interface WorkbookInput {
  month: string;
  peserta: AbsensiPeserta[];
  settings: AbsensiSettings;
  catatan: AbsensiCatatan[];
  today: string;
}

function addTitle(sheet: ExcelJS.Worksheet, title: string) {
  sheet.getCell("A1").value = title;
  sheet.getCell("A1").font = { bold: true, size: 13 };
}

function addRekapSheet(workbook: ExcelJS.Workbook, name: string, title: string, rows: RekapRow[], isStaf: boolean) {
  const sheet = workbook.addWorksheet(name);
  addTitle(sheet, title);
  const header = sheet.getRow(3);
  header.values = isStaf
    ? ["No", "NIPY", "Nama", "Jabatan", "Hadir", "Terlambat", "Pulang Awal", "Tidak Absen Pulang", "Tanpa Keterangan", "Hadir Hari Libur", "Menunggu Verifikasi", "Rata-rata Datang"]
    : ["No", "NIPY", "Nama", "Jabatan", "Hari Hadir", "Tidak Absen Pulang", "Hadir Hari Libur", "Menunggu Verifikasi", "Rata-rata Datang", "Total Durasi"];
  styleHeader(header);
  rows.forEach((row, i) => {
    const base = [i + 1, row.peserta.nipy ?? "", row.peserta.full_name, row.peserta.jabatan, row.hadir];
    sheet.getRow(4 + i).values = isStaf
      ? [...base, row.terlambat, row.pulangAwal, row.tidakPulang, row.tanpaKeterangan, row.hadirHariLibur, row.menunggu, row.rataDatang ?? "-"]
      : [...base, row.tidakPulang, row.hadirHariLibur, row.menunggu, row.rataDatang ?? "-", formatDuration(row.totalMinutes)];
  });
  [6, 20, 38, 22, 10, 12, 12, 14, 14, 14, 14, 14].forEach((w, i) => (sheet.getColumn(i + 1).width = w));
  sheet.views = [{ state: "frozen", ySplit: 3 }];
}

/** Ekspor rekap bulanan. Foto dan koordinat sengaja tidak ikut demi privasi. */
export async function buildAbsensiWorkbook({ month, peserta, settings, catatan, today }: WorkbookInput): Promise<Buffer> {
  const { from, to } = monthRange(month);
  const rekap = buildRekap(peserta, catatan, from, to, settings, today);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "FTK UIMSYA";

  const label = `${month} (ekspor ${today})`;
  addRekapSheet(
    workbook,
    "Rekap Staf",
    `REKAP ABSENSI STAF FTK ${label} • batas datang ${settings.staf_batas_datang}, pulang ${settings.staf_batas_pulang} WIB`,
    rekap.filter((r) => r.peserta.kategori === "staf"),
    true
  );
  addRekapSheet(
    workbook,
    "Rekap Dosen",
    `REKAP ABSENSI DOSEN FTK ${label} • jam kerja fleksibel`,
    rekap.filter((r) => r.peserta.kategori === "dosen"),
    false
  );

  const byId = new Map(peserta.map((p) => [p.id, p]));
  const log = workbook.addWorksheet("Log Absen");
  addTitle(log, `LOG ABSENSI FTK ${label}`);
  const header = log.getRow(3);
  header.values = ["No", "Tanggal", "Jam (WIB)", "Jenis", "NIPY", "Nama", "Kategori", "Zona", "Jarak (m)", "Status", "Keterangan", "Diverifikasi Oleh"];
  styleHeader(header);
  const rows = [...catatan].sort(
    (a, b) =>
      a.attendance_date.localeCompare(b.attendance_date) ||
      byName(byId.get(a.peserta_id) ?? { full_name: "" }, byId.get(b.peserta_id) ?? { full_name: "" }) ||
      a.recorded_at.localeCompare(b.recorded_at)
  );
  rows.forEach((c, i) => {
    const p = byId.get(c.peserta_id);
    log.getRow(4 + i).values = [
      i + 1,
      c.attendance_date,
      jakartaTime(c.recorded_at),
      KIND_LABELS[c.kind],
      p?.nipy ?? "",
      p?.full_name ?? "-",
      p ? KATEGORI_LABELS[p.kategori] : "-",
      c.zona_nama ?? "Luar zona",
      c.distance_m,
      STATUS_LABELS[c.status],
      c.keterangan ?? "",
      c.verified_by ?? "",
    ];
  });
  [6, 12, 10, 10, 20, 34, 10, 14, 10, 20, 40, 22].forEach((w, i) => (log.getColumn(i + 1).width = w));
  log.views = [{ state: "frozen", ySplit: 3 }];

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
