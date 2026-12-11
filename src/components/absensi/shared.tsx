import React from "react";
import { AlertTriangle } from "lucide-react";
import { AbsensiStatusBadge } from "@/components/absensi/status-badge";
import { byName, indexCatatan, isEarlyLeave, isLate, jakartaTime, type DayRecord } from "@/lib/absensi/rekap";
import type { AbsensiAdminData, AbsensiCatatan, AbsensiKategori, AbsensiPeserta, AbsensiSettings } from "@/types/absensi";

export interface DayRow extends DayRecord {
  peserta: AbsensiPeserta;
}

/** Satu baris per peserta aktif untuk satu tanggal, ditambah peserta nonaktif yang tetap punya absen di tanggal itu. */
export function buildDayRows(data: AbsensiAdminData, date: string): DayRow[] {
  const index = indexCatatan(data.catatan);
  return data.peserta
    .filter((p) => p.is_active || index.get(p.id)?.has(date))
    .sort(byName)
    .map((peserta) => {
      const day = index.get(peserta.id)?.get(date);
      return { peserta, datang: day?.datang ?? null, pulang: day?.pulang ?? null };
    });
}

/** "Kampus 1" bila di dalam zona; "350 m dari Kampus 1" bila di luar zona. */
export function locationLabel(catatan: Pick<AbsensiCatatan, "status" | "zona_nama" | "distance_m">): string {
  if (!catatan.zona_nama) return "Tidak ada zona aktif";
  if (catatan.status === "sah") return catatan.zona_nama;
  return `${Math.round(catatan.distance_m)} m dari ${catatan.zona_nama}`;
}

/** Penanda terlambat/pulang awal; hanya untuk staf karena jam dosen fleksibel. */
export function timeFlag(catatan: AbsensiCatatan, kategori: AbsensiKategori, settings: AbsensiSettings): string | null {
  if (kategori !== "staf") return null;
  if (catatan.kind === "datang" && isLate(catatan, settings)) return "Terlambat";
  if (catatan.kind === "pulang" && isEarlyLeave(catatan, settings)) return "Pulang awal";
  return null;
}

/** Sel jam absen yang bisa diklik untuk membuka detail (foto, koordinat, keterangan). */
export function CatatanButton({
  catatan,
  kategori,
  settings,
  onOpen,
}: {
  catatan: AbsensiCatatan | null;
  kategori: AbsensiKategori;
  settings: AbsensiSettings;
  onOpen: (id: string) => void;
}) {
  if (!catatan) return <span className="text-slate-600 dark:text-slate-400">-</span>;
  const flag = timeFlag(catatan, kategori, settings);
  return (
    <button
      type="button"
      onClick={() => onOpen(catatan.id)}
      className="min-h-[44px] text-left rounded-lg px-2 -mx-2 hover:bg-slate-100 dark:hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
      aria-label={`Detail absen ${catatan.kind} pukul ${jakartaTime(catatan.recorded_at)}`}
    >
      <span className="flex flex-wrap items-center gap-1.5">
        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{jakartaTime(catatan.recorded_at)}</span>
        {catatan.status !== "sah" ? <AbsensiStatusBadge status={catatan.status} /> : null}
        {catatan.shared_device ? (
          <>
            <AlertTriangle className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300" aria-hidden="true" />
            <span className="sr-only">Perangkat dipakai bersama</span>
          </>
        ) : null}
      </span>
      <span className="block text-xs text-slate-600 dark:text-slate-400">
        {locationLabel(catatan)}
        {flag ? <span className="ml-1 font-semibold text-red-700 dark:text-red-300">· {flag}</span> : null}
      </span>
    </button>
  );
}
