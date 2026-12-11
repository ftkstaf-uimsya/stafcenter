"use client";

import React, { useEffect, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import type { ImportResult } from "@/lib/inventaris-ftk/use-inventaris-ftk";
import type { InventarisImportIssue, InventarisImportSummary } from "@/types/inventaris-ftk";

interface ImportInventarisModalProps {
  isOpen: boolean;
  busy: boolean;
  onClose: () => void;
  runImport: (file: File, mode: "preview" | "commit", overwrite: boolean) => Promise<ImportResult>;
}

const MAX_ISSUES_SHOWN = 50;

function IssueList({ title, issues, tone }: { title: string; issues: InventarisImportIssue[]; tone: "danger" | "warning" }) {
  if (issues.length === 0) return null;
  const toneClass =
    tone === "danger"
      ? "border-red-300 bg-red-50 text-red-900 dark:border-red-700 dark:bg-red-950/60 dark:text-red-200"
      : "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200";
  return (
    <div className={`rounded-lg border p-3 text-xs ${toneClass}`}>
      <p className="font-semibold">
        {title} ({issues.length})
      </p>
      <ul className="mt-1.5 max-h-40 overflow-y-auto space-y-0.5">
        {issues.slice(0, MAX_ISSUES_SHOWN).map((issue, index) => (
          <li key={`${issue.sheet}-${issue.rowNumber}-${index}`}>
            <span className="font-semibold">{issue.sheet}</span>
            {issue.rowNumber > 0 ? <span className="font-mono"> baris {issue.rowNumber}</span> : null}: {issue.message}
          </li>
        ))}
        {issues.length > MAX_ISSUES_SHOWN ? <li>…dan {issues.length - MAX_ISSUES_SHOWN} lainnya.</li> : null}
      </ul>
    </div>
  );
}

export function ImportInventarisModal({ isOpen, busy, onClose, runImport }: ImportInventarisModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [overwrite, setOverwrite] = useState(true);
  const [summary, setSummary] = useState<InventarisImportSummary | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setFile(null);
    setOverwrite(true);
    setSummary(null);
    setError("");
  }, [isOpen]);

  const preview = async (nextOverwrite = overwrite) => {
    if (!file) {
      setError("Pilih berkas Excel terlebih dahulu.");
      return;
    }
    setError("");
    setSummary(null);
    const result = await runImport(file, "preview", nextOverwrite);
    if (result.error) setError(result.error);
    else if (result.summary) setSummary(result.summary);
  };

  const commit = async () => {
    if (!file) return;
    const result = await runImport(file, "commit", overwrite);
    if (result.error) {
      setError(result.error);
      return;
    }
    onClose();
  };

  const toWrite = summary
    ? summary.sheets.reduce((sum, s) => sum + s.created + (summary.overwrite ? s.updated : 0), 0)
    : 0;
  const canCommit = summary !== null && summary.errors.length === 0 && toWrite > 0;
  const changes = summary?.sheets.flatMap((s) => s.changes.map((c) => ({ ...c, sheet: s.label }))) ?? [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Impor Inventaris FTK dari Excel"
      description='Membaca sheet "Ruang Kelas", "Log Kondisi Kelas", dan "Kantor FTK". Data yang tidak ada di berkas tidak dihapus.'
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="inventaris-import-file" className="block text-sm font-medium text-slate-900 dark:text-slate-100">
            Berkas Excel (.xlsx) *
          </label>
          <input
            id="inventaris-import-file"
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

        <label className="flex items-start gap-3 min-h-[44px] p-3 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
          <input
            type="checkbox"
            checked={overwrite}
            onChange={(e) => {
              setOverwrite(e.target.checked);
              if (summary) void preview(e.target.checked);
            }}
            className="mt-0.5 w-5 h-5 accent-campus-navy dark:accent-sky-400"
          />
          <span className="text-xs text-slate-700 dark:text-slate-300">
            <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">Timpa data yang sudah ada</span>
            Bila tidak dicentang, hanya data baru yang ditambahkan dan data lama yang berbeda dibiarkan.
          </span>
        </label>

        {error ? (
          <div
            role="alert"
            className="p-3 rounded-lg border border-red-600 bg-red-50 dark:bg-red-950 text-xs font-medium text-red-900 dark:text-red-200"
          >
            {error}
          </div>
        ) : null}

        {summary ? (
          <section aria-label="Ringkasan pratinjau impor" className="space-y-3">
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-700 dark:text-slate-300">
                  <tr>
                    <th scope="col" className="px-3 py-2 text-left font-semibold">Data</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">Baru</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">
                      {summary.overwrite ? "Akan ditimpa" : "Dilewati (beda)"}
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">Sama</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-900 dark:text-slate-100">
                  {summary.sheets.map((s) => (
                    <tr key={s.key}>
                      <td className="px-3 py-2">{s.label}</td>
                      <td className="px-3 py-2 text-right font-mono">{s.created}</td>
                      <td className="px-3 py-2 text-right font-mono">{s.updated}</td>
                      <td className="px-3 py-2 text-right font-mono">{s.unchanged}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {changes.length > 0 ? (
              <details className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs text-slate-700 dark:text-slate-300">
                <summary className="cursor-pointer font-semibold text-slate-900 dark:text-slate-100 min-h-[24px]">
                  Lihat data lama yang berbeda ({changes.length}
                  {changes.length >= 40 ? "+" : ""})
                </summary>
                <ul className="mt-2 max-h-56 overflow-y-auto space-y-1.5">
                  {changes.map((c, i) => (
                    <li key={`${c.label}-${i}`}>
                      <span className="font-semibold">{c.label}</span>
                      <span className="block text-red-800 dark:text-red-300">Lama: {c.before}</span>
                      <span className="block text-emerald-800 dark:text-emerald-300">Baru: {c.after}</span>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}

            <IssueList title="Masalah yang harus diperbaiki" issues={summary.errors} tone="danger" />
            <IssueList title="Peringatan" issues={summary.warnings} tone="warning" />
            {summary.errors.length === 0 && toWrite === 0 ? (
              <p className="text-xs text-slate-600 dark:text-slate-400">Tidak ada data baru atau perubahan yang perlu disimpan.</p>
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
          <Button type="button" variant="primary" disabled={busy || !canCommit} onClick={() => void commit()}>
            Simpan {toWrite > 0 ? `${toWrite} Baris` : ""}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
