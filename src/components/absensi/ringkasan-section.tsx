"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { SectionCard, StatCard } from "@/components/inventaris-ftk/shared";
import { CatatanButton, buildDayRows, type DayRow } from "@/components/absensi/shared";
import { KATEGORI_LABELS, formatLongDate, holidayName, isCounted, isLate } from "@/lib/absensi/rekap";
import { LINK_BUTTON_CLASS } from "@/components/tugas-akhir/shared";
import type { AbsensiAdminData } from "@/types/absensi";

interface RingkasanSectionProps {
  data: AbsensiAdminData;
  onOpenCatatan: (id: string) => void;
}

const hadir = (row: DayRow) => Boolean(row.datang && isCounted(row.datang));

export function RingkasanSection({ data, onOpenCatatan }: RingkasanSectionProps) {
  const rows = useMemo(() => buildDayRows(data, data.today).filter((r) => r.peserta.is_active), [data]);
  const libur = holidayName(data.today, data.settings.libur_mingguan);
  const dosen = rows.filter((r) => r.peserta.kategori === "dosen");
  const staf = rows.filter((r) => r.peserta.kategori === "staf");
  const stafTerlambat = staf.filter((r) => r.datang && isCounted(r.datang) && isLate(r.datang, data.settings)).length;
  const belumPulang = rows.filter((r) => r.datang && !r.pulang).length;
  const belumAbsen = rows.filter((r) => !r.datang);
  const sudahAbsen = rows.filter((r) => r.datang);

  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-700 dark:text-slate-300">
        <span className="font-semibold">{formatLongDate(data.today)}</span>
        {libur ? <span className="ml-2 font-semibold text-amber-800 dark:text-amber-300">· {libur}</span> : null}
      </p>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatCard label="Dosen Hadir" value={`${dosen.filter(hadir).length}/${dosen.length}`} />
        <StatCard
          label="Staf Hadir"
          value={`${staf.filter(hadir).length}/${staf.length}`}
          hint={staf.length === 0 ? "Data staf belum diisi" : undefined}
        />
        <StatCard label="Staf Terlambat" value={stafTerlambat} hint={`Batas datang ${data.settings.staf_batas_datang} WIB`} />
        <StatCard label="Belum Absen Pulang" value={belumPulang} />
        <StatCard label="Menunggu Verifikasi" value={data.menunggu.length} hint="Absen di luar zona" />
      </div>

      {data.menunggu.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-amber-600 bg-amber-50 dark:bg-amber-950">
          <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
            {data.menunggu.length} absen di luar zona menunggu keputusan admin.
          </p>
          <Link href="/absensi/verifikasi" className={LINK_BUTTON_CLASS}>
            Buka Verifikasi
          </Link>
        </div>
      ) : null}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <SectionCard title={`Sudah Absen Hari Ini (${sudahAbsen.length})`}>
          {sudahAbsen.length === 0 ? (
            <p className="text-sm text-slate-600 dark:text-slate-400">Belum ada yang absen hari ini.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {sudahAbsen.map((r) => (
                <li key={r.peserta.id} className="py-2 grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-x-4 gap-y-1 items-center">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{r.peserta.full_name}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{KATEGORI_LABELS[r.peserta.kategori]}</p>
                  </div>
                  <CatatanButton catatan={r.datang} kategori={r.peserta.kategori} settings={data.settings} onOpen={onOpenCatatan} />
                  <CatatanButton catatan={r.pulang} kategori={r.peserta.kategori} settings={data.settings} onOpen={onOpenCatatan} />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title={`Belum Absen Hari Ini (${belumAbsen.length})`}>
          {belumAbsen.length === 0 ? (
            <p className="text-sm text-slate-600 dark:text-slate-400">Semua peserta aktif sudah absen datang.</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {belumAbsen.map((r) => (
                <li
                  key={r.peserta.id}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200"
                >
                  {r.peserta.full_name}
                  <span className="ml-1 text-slate-600 dark:text-slate-400">({KATEGORI_LABELS[r.peserta.kategori]})</span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
