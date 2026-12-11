import React from "react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { STATUS_PENDAFTARAN_LABELS } from "@/lib/tugas-akhir/requirements";
import type { StatusPendaftaran, TaMahasiswaInput } from "@/types/tugas-akhir";

export type StatusKey = "ujian_seminar" | "revisi_seminar" | "ujian_ta" | "revisi_ta" | "validasi_ijazah";

export const STATUS_FIELDS: readonly { key: StatusKey; label: string }[] = [
  { key: "ujian_seminar", label: "Ujian Seminar" },
  { key: "revisi_seminar", label: "Revisi Seminar" },
  { key: "ujian_ta", label: "Ujian TA" },
  { key: "revisi_ta", label: "Revisi TA" },
  { key: "validasi_ijazah", label: "Validasi Ijazah" },
];

export function DoneBadge({ done }: { done: boolean }) {
  return <Badge tone={done ? "success" : "neutral"}>{done ? "Sudah" : "Belum"}</Badge>;
}

const STATUS_TONE: Record<StatusPendaftaran, BadgeTone> = {
  menunggu: "warning",
  lengkap: "success",
  perbaikan: "danger",
};

export function StatusPendaftaranBadge({ status }: { status: StatusPendaftaran }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_PENDAFTARAN_LABELS[status]}</Badge>;
}

export function DetailList({ items }: { items: { label: string; value: React.ReactNode; mono?: boolean }[] }) {
  return (
    <dl className="divide-y divide-slate-100 dark:divide-slate-800">
      {items.map(({ label, value, mono }) => (
        <div key={label} className="py-2.5 grid grid-cols-[7.5rem_1fr] gap-3 text-sm">
          <dt className="text-slate-600 dark:text-slate-400">{label}</dt>
          <dd className={`font-semibold text-slate-900 dark:text-slate-100 break-words ${mono ? "font-mono" : ""}`}>
            {value || "-"}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function StatusList({ mahasiswa }: { mahasiswa: Pick<TaMahasiswaInput, StatusKey> }) {
  return (
    <ul role="list" className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {STATUS_FIELDS.map(({ key, label }) => (
        <li
          key={key}
          className="flex items-center justify-between gap-2 p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100"
        >
          {label}
          <DoneBadge done={mahasiswa[key]} />
        </li>
      ))}
    </ul>
  );
}

/** Kerangka halaman publik tanpa sidebar staf, mengikuti pola /verifikasi-surat. */
export function PublicPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="min-h-dvh px-4 py-6 sm:py-10">
      <div className="w-full max-w-3xl mx-auto space-y-5">
        <header className="rounded-xl bg-campus-navy dark:bg-campus-navyDark text-white p-5 sm:p-6">
          <p className="text-sm text-slate-200">Fakultas Tarbiyah dan Keguruan UIMSYA</p>
          <h1 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight">{title}</h1>
        </header>
        {children}
      </div>
    </main>
  );
}

export const PUBLIC_CARD_CLASS =
  "rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6";

export const LINK_BUTTON_CLASS =
  "inline-flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400";
