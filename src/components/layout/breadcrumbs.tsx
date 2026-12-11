"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { useSarpras } from "@/lib/supabase/sarpras-context";

const ROUTE_META: Record<
  string,
  { group: string; subgroup?: string; label: string }
> = {
  "/beranda": { group: "", label: "Beranda" },
  "/profil": { group: "", label: "Profil & Bantuan" },
  "/bantuan": { group: "", label: "Pusat Bantuan" },
  "/aktivitas": { group: "", label: "Aktivitas" },
  "/sarpras/dashboard": { group: "SAPRAS", label: "Ringkasan Operasional" },
  "/sarpras/meja-kerja": {
    group: "Personal Staf",
    label: "Meja Kerja Pixel",
  },
  "/sarpras/sirkulasi-invent": {
    group: "SAPRAS",
    label: "Sirkulasi Invent",
  },
  "/sarpras/sirkulasi-invent/pinjam-cepat": {
    group: "SAPRAS",
    subgroup: "Sirkulasi Invent",
    label: "Pinjam Cepat",
  },
  "/sarpras/inventaris": {
    group: "SAPRAS",
    label: "Inventaris Aset & Barang",
  },
  "/sarpras/inventaris-ftk": {
    group: "SAPRAS",
    subgroup: "Inventaris FTK",
    label: "Rekapitulasi",
  },
  "/sarpras/inventaris-ftk/ruang-kelas": {
    group: "SAPRAS",
    subgroup: "Inventaris FTK",
    label: "Ruang Kelas",
  },
  "/sarpras/inventaris-ftk/log-kondisi": {
    group: "SAPRAS",
    subgroup: "Inventaris FTK",
    label: "Log Kondisi Kelas",
  },
  "/sarpras/inventaris-ftk/kantor": {
    group: "SAPRAS",
    subgroup: "Inventaris FTK",
    label: "Kantor FTK",
  },
  "/sarpras/peminjaman": { group: "SAPRAS", label: "Peminjaman & Reservasi" },
  "/sarpras/pemeliharaan": {
    group: "SAPRAS",
    label: "Pemeliharaan & Laporan Kerusakan",
  },
  "/sarpras/bhp": { group: "SAPRAS", label: "Barang Habis Pakai (ATK)" },
  "/tugas-akhir": { group: "Tugas Akhir", label: "Rekap" },
  "/tugas-akhir/pendaftaran": { group: "Tugas Akhir", label: "Pendaftaran" },
  "/tata-usaha/persuratan": {
    group: "Tata Usaha",
    subgroup: "Persuratan",
    label: "Pusat Kendali & Scan QR",
  },
  "/tata-usaha/persuratan/surat-keluar": {
    group: "Tata Usaha",
    subgroup: "Persuratan",
    label: "Surat Keluar",
  },
  "/tata-usaha/persuratan/persetujuan": {
    group: "Tata Usaha",
    subgroup: "Persuratan",
    label: "Persetujuan TTE",
  },
  "/tata-usaha/persuratan/template": {
    group: "Tata Usaha",
    subgroup: "Persuratan",
    label: "Template & Penomoran",
  },
  "/akademik/jadwal-kuliah": {
    group: "Akademik",
    label: "Jadwal Kuliah",
  },
  "/rekap-perangkat": { group: "Rekap Perangkat", label: "Ringkasan" },
  "/rekap-perangkat/checklist": {
    group: "Rekap Perangkat",
    label: "Checklist Dokumen",
  },
  "/rekap-perangkat/dosen": { group: "Rekap Perangkat", label: "Per Dosen" },
  "/absensi": { group: "Absensi Dosen & Staf", label: "Ringkasan" },
  "/absensi/harian": { group: "Absensi Dosen & Staf", label: "Log Harian" },
  "/absensi/verifikasi": { group: "Absensi Dosen & Staf", label: "Verifikasi Luar Zona" },
  "/absensi/rekap": { group: "Absensi Dosen & Staf", label: "Rekap Bulanan" },
  "/absensi/peserta": { group: "Absensi Dosen & Staf", label: "Peserta & Link" },
  "/absensi/pengaturan": { group: "Absensi Dosen & Staf", label: "Zona & Aturan" },
  "/sarpras/ruangan": {
    group: "Data Master",
    label: "Gedung & Ruangan",
  },
  "/sarpras/kelas": {
    group: "Data Master",
    label: "Kelas & DPM",
  },
  "/sarpras/dosen": { group: "Data Master", label: "Dosen" },
  "/sarpras/makul": { group: "Data Master", label: "Mata Kuliah (Makul)" },
  "/sarpras/pengurus": { group: "Data Master", label: "Pengurus Kampus" },
  "/sarpras/unit": {
    group: "Data Master",
    label: "Unit, Prodi & Ormawa",
  },
  "/sarpras/vendor": {
    group: "Data Master",
    label: "Teknisi & Vendor",
  },
  "/sarpras/referensi": {
    group: "Data Master",
    label: "Master Referensi",
  },
  "/sarpras/akun": { group: "Master Admin", label: "Manajemen Akun Staf" },
  "/login": { group: "", label: "Autentikasi & Sesi Staf" },
};

export function Breadcrumbs() {
  const pathname = usePathname();
  const { defaultHomeHref } = useSarpras();
  const isLoginRoute = pathname === "/login";
  const meta = ROUTE_META[pathname] || {
    group: "SAPRAS",
    label: "Ringkasan Operasional",
  };

  return (
    <nav aria-label="Breadcrumb" className="flex items-center text-xs">
      <ol className="flex flex-wrap items-center gap-1.5 text-slate-600 dark:text-slate-400">
        <li>
          <Link
            href={defaultHomeHref}
            className="font-medium text-slate-700 hover:text-[#1E3A5F] dark:text-slate-300 dark:hover:text-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A5F] dark:focus-visible:ring-sky-400 rounded px-1 py-0.5"
          >
            FTK UIMSYA
          </Link>
        </li>
        {!isLoginRoute && meta.group ? (
          <>
            <li aria-hidden="true">
              <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
            </li>
            <li className="font-medium text-slate-700 dark:text-slate-300">
              {meta.group}
            </li>
          </>
        ) : null}
        {!isLoginRoute && meta.subgroup ? (
          <>
            <li aria-hidden="true">
              <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
            </li>
            <li className="font-medium text-slate-700 dark:text-slate-300">
              {meta.subgroup}
            </li>
          </>
        ) : null}
        <li aria-hidden="true">
          <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
        </li>
        <li
          aria-current="page"
          className="font-bold text-slate-900 dark:text-slate-100"
        >
          {meta.label}
        </li>
      </ol>
    </nav>
  );
}
