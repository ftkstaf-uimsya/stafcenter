"use client";

import React, { useMemo, useState } from "react";
import { Check, FileText } from "lucide-react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import { matchesFlexibleQuery } from "@/lib/search-normalize";
import {
  DOC_LABELS,
  PERANGKAT_DOC_TYPES,
  TEAM_LECTURER_LABEL,
  countSubmitted,
  isDocType,
  missingDocs,
  type DocFilter,
} from "@/lib/rekap-perangkat/perangkat";
import type { PerangkatMutation, MutationResult } from "@/lib/rekap-perangkat/use-rekap-perangkat";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type { PerangkatDocType, PerangkatRow } from "@/types/rekap-perangkat";

type StatusFilter = "ALL" | "belum" | "sudah" | "tidak-wajib";

interface ChecklistSectionProps {
  rows: PerangkatRow[];
  busy: boolean;
  mutate: (mutation: PerangkatMutation) => Promise<MutationResult>;
  onOpenRow: (rowId: string) => void;
}

export function lecturerLabel(row: PerangkatRow): string {
  return row.lecturer_name ?? `${TEAM_LECTURER_LABEL} ${row.prodi}`;
}

export function RowBadges({ row }: { row: PerangkatRow }) {
  return (
    <>
      {!row.is_required ? <Badge tone="neutral">Tidak Wajib</Badge> : null}
      {!row.in_schedule ? <Badge tone="warning">Tidak ada di jadwal</Badge> : null}
    </>
  );
}

function DocCell({
  row,
  doc,
  busy,
  onMark,
  onOpen,
}: {
  row: PerangkatRow;
  doc: PerangkatDocType;
  busy: boolean;
  onMark: () => void;
  onOpen: () => void;
}) {
  if (!row.is_required) return <span className="text-slate-500 dark:text-slate-400">-</span>;
  const document = row.documents[doc];
  const subject = `${DOC_LABELS[doc]} ${row.course_name}`;
  const base =
    "inline-flex items-center justify-center w-11 h-11 rounded-lg border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400";

  if (document) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
        aria-label={`${subject} terkumpul${document.file_name ? " dengan berkas" : ""}, buka detail`}
        title={document.file_name ? `Terkumpul • ${document.file_name}` : "Terkumpul (tanpa berkas)"}
        className={`${base} border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60`}
      >
        {document.file_name ? <FileText className="w-4 h-4" aria-hidden="true" /> : <Check className="w-4 h-4" aria-hidden="true" />}
      </button>
    );
  }
  return (
    <button
      type="button"
      disabled={busy}
      onClick={(e) => {
        e.stopPropagation();
        onMark();
      }}
      aria-label={`Tandai ${subject} terkumpul`}
      title="Belum • klik untuk menandai terkumpul"
      className={`${base} border-dashed border-slate-400 bg-white text-slate-400 hover:border-campus-navy hover:text-campus-navy dark:border-slate-600 dark:bg-slate-900 dark:text-slate-500 dark:hover:border-sky-400 dark:hover:text-sky-300 disabled:opacity-50`}
    >
      <span className="sr-only">Belum</span>
    </button>
  );
}

export function ChecklistSection({ rows, busy, mutate, onOpenRow }: ChecklistSectionProps) {
  const { notify } = useSarpras();
  const [prodiFilter, setProdiFilter] = useState("ALL");
  const [semesterFilter, setSemesterFilter] = useState("ALL");
  const [docFilter, setDocFilter] = useState<DocFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [query, setQuery] = useState("");

  const prodiOptions = useMemo(() => [...new Set(rows.map((r) => r.prodi))].sort(), [rows]);
  const semesterOptions = useMemo(() => [...new Set(rows.map((r) => r.semester))].sort((a, b) => a - b), [rows]);

  const filtered = useMemo(
    () =>
      rows.filter((row) => {
        if (prodiFilter !== "ALL" && row.prodi !== prodiFilter) return false;
        if (semesterFilter !== "ALL" && String(row.semester) !== semesterFilter) return false;
        if (statusFilter === "tidak-wajib" && row.is_required) return false;
        if (statusFilter === "belum" && missingDocs(row, docFilter).length === 0) return false;
        if (statusFilter === "sudah" && (!row.is_required || missingDocs(row, docFilter).length > 0)) return false;
        return matchesFlexibleQuery(`${lecturerLabel(row)} ${row.course_name} ${row.prodi}`, query);
      }),
    [docFilter, prodiFilter, query, rows, semesterFilter, statusFilter]
  );

  const mark = async (row: PerangkatRow, doc: PerangkatDocType) => {
    const result = await mutate({ action: "mark_document", id: row.id, doc_type: doc });
    if (!result.ok) notify("error", "Rekap Perangkat", result.error);
  };

  const visibleDocs = docFilter === "ALL" ? PERANGKAT_DOC_TYPES : [docFilter];

  const columns: DataTableColumn<PerangkatRow>[] = [
    {
      key: "dosen",
      header: "Dosen",
      render: (row) => <span className="font-medium">{lecturerLabel(row)}</span>,
    },
    {
      key: "makul",
      header: "Mata Kuliah",
      render: (row) => (
        <div className="space-y-1 min-w-[180px]">
          <p className="font-medium">{row.course_name}</p>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {row.prodi} • Smt {row.semester} • {row.sks} SKS
          </p>
          <div className="flex flex-wrap gap-1">
            <RowBadges row={row} />
          </div>
        </div>
      ),
    },
    ...visibleDocs.map(
      (doc): DataTableColumn<PerangkatRow> => ({
        key: doc,
        header: DOC_LABELS[doc],
        className: "text-center",
        render: (row) => (
          <DocCell
            row={row}
            doc={doc}
            busy={busy}
            onMark={() => void mark(row, doc)}
            onOpen={() => onOpenRow(row.id)}
          />
        ),
      })
    ),
    {
      key: "lengkap",
      header: "Terkumpul",
      render: (row) =>
        row.is_required ? (
          <span className="font-mono text-xs">
            {countSubmitted(row)}/{PERANGKAT_DOC_TYPES.length}
          </span>
        ) : (
          "-"
        ),
    },
  ];

  return (
    <div className="space-y-4">
      <section
        aria-label="Filter checklist"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
      >
        <Select
          label="Program Studi"
          value={prodiFilter}
          onChange={(e) => setProdiFilter(e.target.value)}
          options={[{ value: "ALL", label: "Semua Prodi" }, ...prodiOptions.map((p) => ({ value: p, label: p }))]}
        />
        <Select
          label="Semester"
          value={semesterFilter}
          onChange={(e) => setSemesterFilter(e.target.value)}
          options={[
            { value: "ALL", label: "Semua Semester" },
            ...semesterOptions.map((s) => ({ value: String(s), label: `Semester ${s}` })),
          ]}
        />
        <Select
          label="Dokumen"
          value={docFilter}
          onChange={(e) => setDocFilter(isDocType(e.target.value) ? e.target.value : "ALL")}
          options={[
            { value: "ALL", label: "Semua Dokumen" },
            ...PERANGKAT_DOC_TYPES.map((d) => ({ value: d, label: DOC_LABELS[d] })),
          ]}
        />
        <Select
          label="Status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          options={[
            { value: "ALL", label: "Semua Status" },
            { value: "belum", label: "Belum Lengkap" },
            { value: "sudah", label: "Sudah Lengkap" },
            { value: "tidak-wajib", label: "Tidak Wajib" },
          ]}
        />
        <Input
          label="Cari"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Dosen, mata kuliah, prodi"
        />
      </section>

      <p className="text-xs text-slate-600 dark:text-slate-400">
        <span className="font-semibold text-slate-900 dark:text-slate-100">{filtered.length}</span> dari {rows.length} baris.
        Klik kotak kosong untuk menandai terkumpul; klik baris untuk mengunggah berkas atau membatalkan.
      </p>

      <DataTable
        columns={columns}
        data={filtered}
        rowKey={(row) => row.id}
        onRowClick={(row) => onOpenRow(row.id)}
        emptyTitle="Tidak ada baris yang cocok"
        emptyDescription="Ubah filter prodi, semester, dokumen, atau status."
      />
    </div>
  );
}
