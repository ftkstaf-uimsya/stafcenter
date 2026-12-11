"use client";

import React, { useMemo, useState } from "react";
import { Check, ChevronRight, Minus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { RowBadges, lecturerLabel } from "@/components/rekap-perangkat/checklist-section";
import {
  ALL_PRODI_KEY,
  DOC_LABELS,
  PERANGKAT_DOC_TYPES,
  filterByCompletion,
  rowsForProdi,
  summarizeByProdi,
  type CompletionFilter,
} from "@/lib/rekap-perangkat/perangkat";
import type { PerangkatRow } from "@/types/rekap-perangkat";

const FILTERS: ReadonlyArray<{ id: CompletionFilter; label: string }> = [
  { id: "semua", label: "Semua" },
  { id: "belum", label: "Belum Lengkap" },
  { id: "lengkap", label: "Lengkap" },
  { id: "tidak-wajib", label: "Tidak Wajib" },
];

interface ProdiDetailModalProps {
  prodi: string;
  rows: PerangkatRow[];
  onClose: () => void;
  onOpenRow: (rowId: string) => void;
}

export function ProdiDetailModal({ prodi, rows, onClose, onOpenRow }: ProdiDetailModalProps) {
  const [filter, setFilter] = useState<CompletionFilter>("semua");
  const prodiRows = useMemo(() => rowsForProdi(rows, prodi), [rows, prodi]);
  const { total } = useMemo(() => summarizeByProdi(prodiRows), [prodiRows]);
  const visibleRows = filterByCompletion(prodiRows, filter);

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Detail Prodi ${prodi}`}
      description={`${prodi === ALL_PRODI_KEY ? "Semua prodi. " : ""}Pilih mata kuliah untuk membuka dokumennya.`}
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {PERANGKAT_DOC_TYPES.map((doc) => (
            <SummaryItem
              key={doc}
              label={DOC_LABELS[doc]}
              value={`${total.docs[doc].submitted}/${total.docs[doc].required}`}
            />
          ))}
          <SummaryItem label="Lengkap 5 Dokumen" value={`${total.complete}/${total.rows}`} />
        </dl>

        <div role="group" aria-label="Saring mata kuliah" className="flex flex-wrap gap-2">
          {FILTERS.map(({ id, label }) => {
            const isSelected = filter === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setFilter(id)}
                className={`min-h-[44px] px-4 rounded-full border text-sm font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400 ${
                  isSelected
                    ? "border-campus-navy bg-campus-navy text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                }`}
              >
                {label} ({filterByCompletion(prodiRows, id).length})
              </button>
            );
          })}
        </div>

        {visibleRows.length > 0 ? (
          <ul
            role="list"
            aria-label="Daftar mata kuliah"
            className="rounded-xl border border-slate-200 divide-y divide-slate-200 overflow-hidden dark:border-slate-800 dark:divide-slate-800"
          >
            {visibleRows.map((row) => (
              <li key={row.id}>
                <CourseButton row={row} onClick={() => onOpenRow(row.id)} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-6 text-center text-sm rounded-xl border border-dashed border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-400">
            Tidak ada mata kuliah pada saringan ini.
          </p>
        )}
      </div>
    </Modal>
  );
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800">
      <dt className="text-xs text-slate-600 dark:text-slate-400">{label}</dt>
      <dd className="font-mono text-base font-bold text-slate-900 dark:text-slate-100">{value}</dd>
    </div>
  );
}

function CourseButton({ row, onClick }: { row: PerangkatRow; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full min-h-[64px] px-4 py-3 flex items-center gap-3 text-left hover:bg-slate-50 transition-colors duration-150 dark:hover:bg-slate-800/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
    >
      <span className="flex-1 min-w-0 space-y-1.5">
        <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{row.course_name}</span>
        <span className="block text-xs text-slate-600 dark:text-slate-400">
          {row.prodi} • Smt {row.semester} • {lecturerLabel(row)}
        </span>
        <span className="flex flex-wrap gap-1.5">
          <RowBadges row={row} />
          {row.is_required
            ? PERANGKAT_DOC_TYPES.map((doc) => {
                const isSubmitted = Boolean(row.documents[doc]);
                const Icon = isSubmitted ? Check : Minus;
                return (
                  <Badge key={doc} tone={isSubmitted ? "success" : "neutral"}>
                    <Icon className="w-3 h-3" aria-hidden="true" />
                    {DOC_LABELS[doc]}
                    <span className="sr-only">{isSubmitted ? " terkumpul" : " belum"}</span>
                  </Badge>
                );
              })
            : null}
        </span>
      </span>
      <ChevronRight className="w-4 h-4 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
    </button>
  );
}
