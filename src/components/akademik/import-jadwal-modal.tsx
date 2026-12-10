"use client";

import React, { useEffect, useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { formatPeriodLabel } from "@/lib/akademik/schedule";
import type { ScheduleImportIssue, ScheduleImportSummary } from "@/types/akademik";

interface ImportJadwalModalProps {
  isOpen: boolean;
  periods: string[];
  defaultPeriod: string;
  busy: boolean;
  onClose: () => void;
  runImport: (
    file: File,
    period: string,
    mode: "preview" | "commit"
  ) => Promise<{ summary?: ScheduleImportSummary; message?: string; error?: string }>;
}

const MAX_ISSUES_SHOWN = 50;

function IssueList({ title, issues, tone }: { title: string; issues: ScheduleImportIssue[]; tone: "danger" | "warning" }) {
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
      <ul className="mt-1.5 max-h-48 overflow-y-auto space-y-0.5">
        {issues.slice(0, MAX_ISSUES_SHOWN).map((issue, index) => (
          <li key={`${issue.rowNumber}-${index}`}>
            {issue.rowNumber > 0 ? <span className="font-mono">Baris {issue.rowNumber}: </span> : null}
            {issue.message}
          </li>
        ))}
        {issues.length > MAX_ISSUES_SHOWN ? <li>…dan {issues.length - MAX_ISSUES_SHOWN} lainnya.</li> : null}
      </ul>
    </div>
  );
}

export function ImportJadwalModal({ isOpen, periods, defaultPeriod, busy, onClose, runImport }: ImportJadwalModalProps) {
  const [period, setPeriod] = useState(defaultPeriod);
  const [file, setFile] = useState<File | null>(null);
  const [summary, setSummary] = useState<ScheduleImportSummary | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setPeriod(defaultPeriod);
    setFile(null);
    setSummary(null);
    setError("");
  }, [defaultPeriod, isOpen]);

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

  const canCommit = summary !== null && summary.errors.length === 0 && summary.sessions > 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Impor Jadwal dari Excel"
      description="Impor mengganti seluruh jadwal pada periode terpilih. Dosen, makul, kelas, dan ruang yang belum ada akan ditambahkan ke Data Master."
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40">
          <p className="text-xs text-slate-700 dark:text-slate-300">
            Gunakan templat agar nama kolom dan format jam sesuai.
          </p>
          <a
            href="/api/akademik/template"
            className="inline-flex items-center gap-2 min-h-[44px] px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-800 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Unduh Templat
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Periode Akademik *"
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value);
              setSummary(null);
            }}
            options={periods.map((p) => ({ value: p, label: formatPeriodLabel(p) }))}
          />
          <div className="space-y-1.5">
            <label htmlFor="jadwal-import-file" className="block text-sm font-medium text-slate-900 dark:text-slate-100">
              Berkas Excel (.xlsx) *
            </label>
            <input
              id="jadwal-import-file"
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
        </div>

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
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {[
                ["Baris Excel", summary.totalRows],
                ["Sesi Jadwal", summary.sessions],
                ["Makul Baru", summary.newCourses],
                ["Kelas Baru", summary.newClasses.length],
                ["Dosen Baru", summary.newLecturers.length],
                ["Ruang Baru", summary.newRooms.length],
                ["Galat", summary.errors.length],
                ["Peringatan", summary.warnings.length],
              ].map(([label, value]) => (
                <div key={label} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  <dt className="text-slate-600 dark:text-slate-400">{label}</dt>
                  <dd className="mt-0.5 font-mono text-base font-bold text-slate-900 dark:text-slate-100">{value}</dd>
                </div>
              ))}
            </dl>
            {summary.newClasses.length > 0 ? (
              <p className="text-xs text-slate-700 dark:text-slate-300">
                <span className="font-semibold">Kelas baru:</span>{" "}
                <span className="font-mono">{summary.newClasses.join(", ")}</span>
              </p>
            ) : null}
            {summary.newRooms.length > 0 ? (
              <p className="text-xs text-slate-700 dark:text-slate-300">
                <span className="font-semibold">Ruang baru:</span>{" "}
                <span className="font-mono">{summary.newRooms.join(", ")}</span>
              </p>
            ) : null}
            <IssueList title="Galat yang harus diperbaiki" issues={summary.errors} tone="danger" />
            <IssueList title="Peringatan" issues={summary.warnings} tone="warning" />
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
            Impor {summary ? `${summary.sessions} Sesi` : ""}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
