"use client";

import React, { useMemo, useState } from "react";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Input } from "@/components/ui/input";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { CatatanButton, buildDayRows, type DayRow } from "@/components/absensi/shared";
import { KATEGORI_LABELS, durationMinutes, formatDuration, formatLongDate, holidayName } from "@/lib/absensi/rekap";
import type { AbsensiAdminData, AbsensiKategori } from "@/types/absensi";

type KategoriFilter = AbsensiKategori | "semua";

interface HarianSectionProps {
  data: AbsensiAdminData;
  onOpenCatatan: (id: string) => void;
}

export function HarianSection({ data, onOpenCatatan }: HarianSectionProps) {
  const [kategori, setKategori] = useState<KategoriFilter>("semua");
  const [query, setQuery] = useState("");
  const date = data.from;
  const allRows = useMemo(() => buildDayRows(data, date), [data, date]);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRows.filter(
      (r) =>
        (kategori === "semua" || r.peserta.kategori === kategori) &&
        (!q || r.peserta.full_name.toLowerCase().includes(q) || (r.peserta.nipy ?? "").includes(q))
    );
  }, [allRows, kategori, query]);
  const libur = holidayName(date, data.settings.libur_mingguan);
  const count = (k: AbsensiKategori) => allRows.filter((r) => r.peserta.kategori === k).length;

  const columns: DataTableColumn<DayRow>[] = [
    {
      key: "nama",
      header: "Nama",
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900 dark:text-slate-100">{r.peserta.full_name}</p>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {KATEGORI_LABELS[r.peserta.kategori]}
            {r.peserta.nipy ? <span className="font-mono"> · {r.peserta.nipy}</span> : null}
            {!r.peserta.is_active ? " · Nonaktif" : null}
          </p>
        </div>
      ),
    },
    {
      key: "datang",
      header: "Datang",
      render: (r) => <CatatanButton catatan={r.datang} kategori={r.peserta.kategori} settings={data.settings} onOpen={onOpenCatatan} />,
    },
    {
      key: "pulang",
      header: "Pulang",
      render: (r) => <CatatanButton catatan={r.pulang} kategori={r.peserta.kategori} settings={data.settings} onOpen={onOpenCatatan} />,
    },
    { key: "durasi", header: "Durasi", render: (r) => <span className="font-mono text-xs">{formatDuration(durationMinutes(r))}</span> },
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-700 dark:text-slate-300">
        <span className="font-semibold">{formatLongDate(date)}</span>
        {libur ? <span className="ml-2 font-semibold text-amber-800 dark:text-amber-300">· {libur}</span> : null}
        <span className="ml-2">· {allRows.filter((r) => r.datang).length} dari {allRows.length} peserta absen datang</span>
      </p>
      <div className="flex flex-col sm:flex-row sm:items-end gap-3">
        <SegmentedTabs<KategoriFilter>
          ariaLabel="Filter kategori"
          activeId={kategori}
          onChange={setKategori}
          tabs={[
            { id: "semua", label: "Semua", count: allRows.length },
            { id: "dosen", label: "Dosen", count: count("dosen") },
            { id: "staf", label: "Staf", count: count("staf") },
          ]}
        />
        <div className="sm:w-72">
          <Input label="Cari nama atau NIPY" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>
      <DataTable
        columns={columns}
        data={rows}
        rowKey={(r) => r.peserta.id}
        emptyTitle="Tidak ada peserta"
        emptyDescription="Ubah filter atau tambahkan peserta di menu Peserta & Link."
      />
    </div>
  );
}
