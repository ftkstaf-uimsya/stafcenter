"use client";

import React, { useMemo, useState } from "react";
import { Copy, MessageCircle } from "lucide-react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import { matchesFlexibleQuery } from "@/lib/search-normalize";
import {
  DOC_LABELS,
  PERANGKAT_DOC_TYPES,
  buildReminderText,
  isDocType,
  percent,
  summarizeByLecturer,
  toWhatsAppNumber,
  type DocFilter,
  type LecturerSummary,
} from "@/lib/rekap-perangkat/perangkat";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ProgressBar } from "@/components/rekap-perangkat/ringkasan-section";
import type { PerangkatRow } from "@/types/rekap-perangkat";

interface DosenSectionProps {
  rows: PerangkatRow[];
  periodLabel: string;
  onOpenRow: (rowId: string) => void;
}

function LecturerCard({
  lecturer,
  periodLabel,
  onOpenRow,
}: {
  lecturer: LecturerSummary;
  periodLabel: string;
  onOpenRow: (rowId: string) => void;
}) {
  const { notify } = useSarpras();
  const value = percent(lecturer.submitted, lecturer.required);
  const complete = lecturer.missing.length === 0;
  const reminder = complete ? "" : buildReminderText(lecturer, periodLabel);
  const waNumber = toWhatsAppNumber(lecturer.phone);

  const copyReminder = async () => {
    try {
      await navigator.clipboard.writeText(reminder);
      notify("success", "Rekap Perangkat", `Pesan pengingat untuk ${lecturer.name} disalin.`);
    } catch {
      notify("error", "Rekap Perangkat", "Browser menolak akses papan klip. Izinkan akses papan klip untuk situs ini lalu coba lagi.");
    }
  };

  return (
    <article className="flex flex-col gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <header className="space-y-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{lecturer.name}</h3>
          <Badge tone={complete ? "success" : lecturer.submitted === 0 ? "danger" : "warning"}>
            {complete ? "Lengkap" : lecturer.submitted === 0 ? "Belum Sama Sekali" : "Sebagian"}
          </Badge>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          {lecturer.courses} mata kuliah • {lecturer.sks} SKS diampu
        </p>
      </header>

      <div className="space-y-1">
        <p className="font-mono text-xs text-slate-700 dark:text-slate-300">
          {lecturer.submitted}/{lecturer.required} dokumen ({value}%)
        </p>
        <ProgressBar value={value} label={`Kelengkapan ${lecturer.name}`} />
      </div>

      {lecturer.missing.length > 0 ? (
        <ul className="space-y-1.5" aria-label={`Kekurangan ${lecturer.name}`}>
          {lecturer.missing.map((m) => (
            <li key={m.rowId}>
              <button
                type="button"
                onClick={() => onOpenRow(m.rowId)}
                className="w-full min-h-[44px] text-left p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
              >
                <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {m.courseName}{" "}
                  <span className="font-normal text-slate-600 dark:text-slate-400">
                    ({m.prodi} smt {m.semester})
                  </span>
                </span>
                <span className="mt-1 flex flex-wrap gap-1">
                  {m.docs.map((d) => (
                    <Badge key={d} tone="warning">
                      {DOC_LABELS[d]}
                    </Badge>
                  ))}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {!complete ? (
        <div className="mt-auto flex flex-wrap gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          <Button type="button" variant="outline" size="sm" onClick={() => void copyReminder()}>
            <Copy className="w-4 h-4" aria-hidden="true" />
            Salin Pesan Pengingat
          </Button>
          {waNumber ? (
            <a
              href={`https://wa.me/${waNumber}?text=${encodeURIComponent(reminder)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 min-h-[44px] px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              Kirim via WhatsApp
            </a>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

export function DosenSection({ rows, periodLabel, onOpenRow }: DosenSectionProps) {
  const [docFilter, setDocFilter] = useState<DocFilter>("ALL");
  const [onlyIncomplete, setOnlyIncomplete] = useState(true);
  const [query, setQuery] = useState("");

  const lecturers = useMemo(() => summarizeByLecturer(rows, docFilter), [docFilter, rows]);
  const visible = lecturers.filter(
    (l) => (!onlyIncomplete || l.missing.length > 0) && matchesFlexibleQuery(l.name, query)
  );
  const incomplete = lecturers.filter((l) => l.missing.length > 0).length;

  return (
    <div className="space-y-4">
      <section
        aria-label="Filter dosen"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
      >
        <Select
          label="Dokumen yang Ditagih"
          value={docFilter}
          onChange={(e) => setDocFilter(isDocType(e.target.value) ? e.target.value : "ALL")}
          options={[
            { value: "ALL", label: "Semua Dokumen" },
            ...PERANGKAT_DOC_TYPES.map((d) => ({ value: d, label: DOC_LABELS[d] })),
          ]}
        />
        <Input label="Cari Dosen" type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        <label className="flex items-center gap-3 min-h-[44px] self-end px-3 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer text-sm text-slate-900 dark:text-slate-100">
          <input
            type="checkbox"
            checked={onlyIncomplete}
            onChange={(e) => setOnlyIncomplete(e.target.checked)}
            className="w-5 h-5 accent-campus-navy dark:accent-sky-400"
          />
          Hanya yang belum lengkap
        </label>
      </section>

      <p className="text-xs text-slate-600 dark:text-slate-400">
        <span className="font-semibold text-slate-900 dark:text-slate-100">{incomplete}</span> dari {lecturers.length} dosen
        belum lengkap untuk {docFilter === "ALL" ? "semua dokumen" : DOC_LABELS[docFilter]}.
      </p>

      {visible.length === 0 ? (
        <p className="p-8 text-center text-sm text-slate-600 dark:text-slate-400 rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
          {onlyIncomplete && incomplete === 0 ? "Semua dosen sudah lengkap." : "Tidak ada dosen yang cocok dengan pencarian."}
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {visible.map((lecturer) => (
            <LecturerCard key={lecturer.key} lecturer={lecturer} periodLabel={periodLabel} onOpenRow={onOpenRow} />
          ))}
        </div>
      )}
    </div>
  );
}
