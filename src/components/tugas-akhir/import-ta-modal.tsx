"use client";

import React, { useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import type { ImportPreview, MutationResult } from "@/lib/tugas-akhir/use-tugas-akhir";
import { FormError, StatCard } from "@/components/inventaris-ftk/shared";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import type { TaImportSummary } from "@/types/tugas-akhir";

interface ImportTaModalProps {
  busy: boolean;
  previewImport: (file: File) => Promise<ImportPreview>;
  commitImport: (file: File) => Promise<MutationResult>;
  onClose: () => void;
}

export function ImportTaModal({ busy, previewImport, commitImport, onClose }: ImportTaModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [summary, setSummary] = useState<TaImportSummary | null>(null);
  const [error, setError] = useState("");
  const changes = summary ? summary.baru + summary.diubah : 0;

  const preview = async () => {
    if (!file) return;
    setError("");
    const result = await previewImport(file);
    if ("summary" in result) setSummary(result.summary);
    else setError(result.error);
  };

  const commit = async () => {
    if (!file) return;
    setError("");
    const result = await commitImport(file);
    if (result.ok) onClose();
    else setError(result.error);
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Impor Data Tugas Akhir dari Excel"
      description="Data dicocokkan per NIM. Sel kosong tidak mengubah data yang sudah ada, dan data yang tidak ada di berkas tidak dihapus."
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="ta-import-file" className="block text-sm font-medium text-slate-900 dark:text-slate-100">
            Berkas Excel (.xlsx) *
          </label>
          <input
            id="ta-import-file"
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
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <StatCard label="Mahasiswa baru" value={summary.baru} />
              <StatCard label="Akan diubah" value={summary.diubah} />
              <StatCard label="Sama" value={summary.sama} />
              <StatCard label="Baris dilewati" value={summary.issues.length} />
            </div>
            {summary.issues.length > 0 ? (
              <div className="rounded-lg border p-3 text-xs border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
                <p className="font-semibold">Baris berikut tidak akan diimpor:</p>
                <ul className="mt-1.5 max-h-48 overflow-y-auto space-y-0.5">
                  {summary.issues.map((issue, index) => (
                    <li key={`${issue.rowNumber}-${index}`}>
                      <span className="font-mono">Baris {issue.rowNumber}</span>: {issue.message}
                    </li>
                  ))}
                </ul>
              </div>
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
          <Button type="button" disabled={busy || changes === 0} onClick={() => void commit()}>
            {changes > 0 ? `Impor ${changes} Data` : "Impor"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
