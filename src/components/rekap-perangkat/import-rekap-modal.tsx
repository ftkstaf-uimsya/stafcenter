"use client";

import React, { useEffect, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { formatPeriodLabel } from "@/lib/akademik/schedule";
import type { ImportResult } from "@/lib/rekap-perangkat/use-rekap-perangkat";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/inventaris-ftk/shared";
import type { PerangkatImportIssue, PerangkatImportSummary } from "@/types/rekap-perangkat";

interface ImportRekapModalProps {
  isOpen: boolean;
  busy: boolean;
  period: string;
  onClose: () => void;
  runImport: (file: File, period: string, mode: "preview" | "commit") => Promise<ImportResult>;
}

const MAX_ISSUES_SHOWN = 60;

function IssueList({ title, issues }: { title: string; issues: PerangkatImportIssue[] }) {
  if (issues.length === 0) return null;
  return (
    <div className="rounded-lg border p-3 text-xs border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
      <p className="font-semibold">
        {title} ({issues.length})
      </p>
      <ul className="mt-1.5 max-h-48 overflow-y-auto space-y-0.5">
        {issues.slice(0, MAX_ISSUES_SHOWN).map((issue, index) => (
          <li key={`${issue.rowNumber}-${index}`}>
            <span className="font-mono">Baris {issue.rowNumber}</span>: {issue.message}
          </li>
        ))}
        {issues.length > MAX_ISSUES_SHOWN ? <li>…dan {issues.length - MAX_ISSUES_SHOWN} lainnya.</li> : null}
      </ul>
    </div>
  );
}

export function ImportRekapModal({ isOpen, busy, period, onClose, runImport }: ImportRekapModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [summary, setSummary] = useState<PerangkatImportSummary | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setFile(null);
    setSummary(null);
    setError("");
  }, [isOpen]);

  const preview = async () => {
    if (!file) {
      setError("Pilih berkas Excel terlebih dahulu.");
      return;
    }
    setError("");
    setSummary(null);
    const result = await runImport(file, period, "preview");
    if (result.error) setError(result.error);
    else if (result.summary) setSummary(result.summary);
  };

  const commit = async () => {
    if (!file) return;
    const result = await runImport(file, period, "commit");
    if (result.error) {
      setError(result.error);
      return;
    }
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Impor Centang dari Excel Rekap Lama"
      description={`Tanda √ di sheet FTK dicatat sebagai dokumen terkumpul (tanpa berkas) untuk ${formatPeriodLabel(period)}. Dokumen yang sudah tercatat tidak diubah.`}
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="perangkat-import-file" className="block text-sm font-medium text-slate-900 dark:text-slate-100">
            Berkas Excel (.xlsx) *
          </label>
          <input
            id="perangkat-import-file"
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setSummary(null);
              setError("");
            }}
            className="block w-full min-h-[44px] text-xs text-slate-700 dark:text-slate-300 file:mr-3 file:min-h-[44px] file:px-3 file:rounded-lg file:border file:border-slate-300 dark:file:border-slate-600 file:bg-white dark:file:bg-slate-800 file:text-slate-900 dark:file:text-slate-100 file:font-semibold"
          />
        </div>

        <FormError message={error} />

        {summary ? (
          <section aria-label="Ringkasan pratinjau impor" className="space-y-3">
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              {[
                { label: `Baris di sheet ${summary.sheetName}`, value: summary.totalRows },
                { label: "Baris bercentang yang cocok", value: summary.matchedRows },
                { label: "Centang baru", value: summary.newMarks },
                { label: "Sudah tercatat (dilewati)", value: summary.existingMarks },
              ].map(({ label, value }) => (
                <div key={label} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                  <dt className="text-xs text-slate-600 dark:text-slate-400">{label}</dt>
                  <dd className="mt-0.5 font-mono text-xl font-bold text-slate-900 dark:text-slate-100">{value}</dd>
                </div>
              ))}
            </dl>
            <IssueList title="Baris bercentang yang tidak cocok dengan rekap (dilewati, centang manual)" issues={summary.unmatched} />
            <IssueList title="Peringatan" issues={summary.warnings} />
            {summary.newMarks === 0 ? (
              <p className="text-xs text-slate-600 dark:text-slate-400">Tidak ada centang baru yang perlu dicatat.</p>
            ) : null}
          </section>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <Button type="button" variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button type="button" variant="secondary" disabled={busy || !file} onClick={() => void preview()}>
            <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
            Periksa Berkas
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={busy || !summary || summary.newMarks === 0}
            onClick={() => void commit()}
          >
            Catat {summary && summary.newMarks > 0 ? `${summary.newMarks} Centang` : "Centang"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
