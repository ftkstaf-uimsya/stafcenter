"use client";

import React, { useMemo, useState } from "react";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { SectionCard, StatCard } from "@/components/inventaris-ftk/shared";
import { ProdiDetailModal } from "@/components/rekap-perangkat/prodi-detail-modal";
import {
  DOC_LABELS,
  PERANGKAT_DOC_TYPES,
  countSubmitted,
  percent,
  summarizeByLecturer,
  summarizeByProdi,
  type DocProgress,
  type ProdiProgress,
} from "@/lib/rekap-perangkat/perangkat";
import type { PerangkatRow } from "@/types/rekap-perangkat";

export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
    >
      <div className="h-full rounded-full bg-campus-navy dark:bg-sky-400" style={{ width: `${value}%` }} />
    </div>
  );
}

function DocProgressCell({ progress, label }: { progress: DocProgress; label: string }) {
  const value = percent(progress.submitted, progress.required);
  return (
    <div className="min-w-[88px] space-y-1">
      <p className="font-mono text-xs">
        {progress.submitted}/{progress.required} <span className="text-slate-600 dark:text-slate-400">({value}%)</span>
      </p>
      <ProgressBar value={value} label={label} />
    </div>
  );
}

interface RingkasanSectionProps {
  rows: PerangkatRow[];
  onOpenRow: (rowId: string) => void;
}

export function RingkasanSection({ rows, onOpenRow }: RingkasanSectionProps) {
  const [detailProdi, setDetailProdi] = useState<string | null>(null);
  const { prodi, total } = useMemo(() => summarizeByProdi(rows), [rows]);
  const lecturers = useMemo(() => summarizeByLecturer(rows, "ALL"), [rows]);
  const untouched = useMemo(() => {
    const submittedRows = new Set(rows.filter((r) => countSubmitted(r) > 0).map((r) => r.lecturer_id ?? `tim:${r.prodi}`));
    return lecturers.filter((l) => !submittedRows.has(l.key)).length;
  }, [lecturers, rows]);
  const notRequired = rows.length - total.rows;

  const columns: DataTableColumn<ProdiProgress>[] = [
    { key: "prodi", header: "Prodi", render: (p) => <span className="font-semibold">{p.prodi}</span> },
    { key: "rows", header: "Makul × Dosen", render: (p) => <span className="font-mono">{p.rows}</span> },
    ...PERANGKAT_DOC_TYPES.map(
      (doc): DataTableColumn<ProdiProgress> => ({
        key: doc,
        header: DOC_LABELS[doc],
        render: (p) => <DocProgressCell progress={p.docs[doc]} label={`${DOC_LABELS[doc]} prodi ${p.prodi}`} />,
      })
    ),
    {
      key: "complete",
      header: "Lengkap 5 Dokumen",
      render: (p) => (
        <span className="font-mono text-xs">
          {p.complete}/{p.rows}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {PERANGKAT_DOC_TYPES.map((doc) => (
          <StatCard
            key={doc}
            label={DOC_LABELS[doc]}
            value={`${percent(total.docs[doc].submitted, total.docs[doc].required)}%`}
            hint={`${total.docs[doc].submitted} dari ${total.docs[doc].required} terkumpul`}
          />
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatCard label="Baris Lengkap 5 Dokumen" value={`${total.complete}/${total.rows}`} hint="pasangan makul & dosen" />
        <StatCard
          label="Dosen Belum Mengumpulkan Apa Pun"
          value={`${untouched}/${lecturers.length}`}
          hint="lihat menu Per Dosen"
        />
        <StatCard label="Tidak Wajib" value={notRequired} hint="Tim Prodi (KKN, PPL, Skripsi) atau ditandai staf" />
      </div>

      <SectionCard title="Progres per Prodi">
        <DataTable
          columns={columns}
          data={[...prodi, total]}
          rowKey={(p) => p.prodi}
          onRowClick={(p) => setDetailProdi(p.prodi)}
          emptyTitle="Belum ada baris wajib"
          emptyDescription="Semua baris rekap periode ini ditandai tidak wajib."
        />
      </SectionCard>

      {detailProdi ? (
        <ProdiDetailModal
          prodi={detailProdi}
          rows={rows}
          onClose={() => setDetailProdi(null)}
          onOpenRow={(rowId) => {
            setDetailProdi(null);
            onOpenRow(rowId);
          }}
        />
      ) : null}
    </div>
  );
}
