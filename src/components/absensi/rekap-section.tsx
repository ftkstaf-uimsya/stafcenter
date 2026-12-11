"use client";

import React, { useMemo, useState } from "react";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { buildRekap, byName, formatDuration, type RekapRow } from "@/lib/absensi/rekap";
import type { AbsensiAdminData, AbsensiKategori } from "@/types/absensi";

const num = (value: number, warn = false) => (
  <span className={`font-mono ${warn && value > 0 ? "font-bold text-red-700 dark:text-red-300" : ""}`}>{value}</span>
);

const NAME_COLUMN: DataTableColumn<RekapRow> = {
  key: "nama",
  header: "Nama",
  render: (r) => (
    <div>
      <p className="font-semibold text-slate-900 dark:text-slate-100">{r.peserta.full_name}</p>
      <p className="text-xs text-slate-600 dark:text-slate-400">
        {r.peserta.nipy ? <span className="font-mono">{r.peserta.nipy}</span> : r.peserta.jabatan}
        {!r.peserta.is_active ? " · Nonaktif" : null}
      </p>
    </div>
  ),
};

const COMMON_TAIL: DataTableColumn<RekapRow>[] = [
  { key: "tidakPulang", header: "Tidak Absen Pulang", render: (r) => num(r.tidakPulang, true) },
  { key: "menunggu", header: "Menunggu Verifikasi", render: (r) => num(r.menunggu) },
  { key: "rataDatang", header: "Rata-rata Datang", render: (r) => <span className="font-mono">{r.rataDatang ?? "-"}</span> },
  { key: "total", header: "Total Jam", render: (r) => <span className="font-mono text-xs">{formatDuration(r.totalMinutes)}</span> },
];

const COLUMNS: Record<AbsensiKategori, DataTableColumn<RekapRow>[]> = {
  staf: [
    NAME_COLUMN,
    { key: "hadir", header: "Hadir", render: (r) => num(r.hadir) },
    { key: "terlambat", header: "Terlambat", render: (r) => num(r.terlambat, true) },
    { key: "pulangAwal", header: "Pulang Awal", render: (r) => num(r.pulangAwal, true) },
    { key: "tanpaKeterangan", header: "Tanpa Keterangan", render: (r) => num(r.tanpaKeterangan, true) },
    ...COMMON_TAIL,
  ],
  dosen: [
    NAME_COLUMN,
    { key: "hadir", header: "Hari Hadir", render: (r) => num(r.hadir) },
    { key: "hadirHariLibur", header: "Hadir Hari Libur", render: (r) => num(r.hadirHariLibur) },
    ...COMMON_TAIL,
  ],
};

export function RekapSection({ data }: { data: AbsensiAdminData }) {
  const [kategori, setKategori] = useState<AbsensiKategori>("staf");
  const rows = useMemo(
    () =>
      buildRekap([...data.peserta].sort(byName), data.catatan, data.from, data.to, data.settings, data.today)
        // Peserta nonaktif hanya tampil bila punya kehadiran di bulan ini.
        .filter((r) => r.peserta.is_active || r.hadir > 0 || r.menunggu > 0),
    [data]
  );
  const visible = rows.filter((r) => r.peserta.kategori === kategori);
  const count = (k: AbsensiKategori) => rows.filter((r) => r.peserta.kategori === k).length;

  return (
    <div className="space-y-4">
      <SegmentedTabs<AbsensiKategori>
        ariaLabel="Kategori rekap"
        activeId={kategori}
        onChange={setKategori}
        tabs={[
          { id: "staf", label: "Staf", count: count("staf") },
          { id: "dosen", label: "Dosen", count: count("dosen") },
        ]}
      />
      <p className="text-xs text-slate-600 dark:text-slate-400">
        {kategori === "staf"
          ? `Batas datang ${data.settings.staf_batas_datang} WIB, batas pulang ${data.settings.staf_batas_pulang} WIB. Hari libur dan hari yang belum selesai tidak dihitung tanpa keterangan.`
          : "Jam dosen fleksibel: yang dihitung hanya hari hadir dan kelengkapan absen pulang."}{" "}
        Absen luar zona baru dihitung setelah disahkan admin.
      </p>
      <DataTable
        columns={COLUMNS[kategori]}
        data={visible}
        rowKey={(r) => r.peserta.id}
        emptyTitle={kategori === "staf" ? "Belum ada data staf" : "Belum ada data dosen"}
        emptyDescription="Tambahkan peserta di menu Peserta & Link."
      />
    </div>
  );
}
