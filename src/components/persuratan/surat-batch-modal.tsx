"use client";

import React, { useEffect, useMemo, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { FormError } from "@/components/persuratan/form-fields";
import { findMissingVariables } from "@/lib/persuratan/template";
import type { ParsedExcel } from "@/lib/persuratan/use-persuratan";
import type { PersuratanData, SuratSifat } from "@/types/persuratan";

const PREVIEW_LIMIT = 50;

function todayWibIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

interface SuratBatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: PersuratanData;
  busy: boolean;
  mutate: (body: Record<string, unknown>) => Promise<boolean>;
  parseExcel: (file: File) => Promise<ParsedExcel | null>;
}

export function SuratBatchModal({ isOpen, onClose, data, busy, mutate, parseExcel }: SuratBatchModalProps) {
  const templates = data.templates.filter((t) => t.is_active);
  const [templateId, setTemplateId] = useState("");
  const [signerId, setSignerId] = useState("");
  const [tanggal, setTanggal] = useState(todayWibIso());
  const [judul, setJudul] = useState("");
  const [sifat, setSifat] = useState<SuratSifat>("Biasa");
  const [sheet, setSheet] = useState<ParsedExcel | null>(null);
  const [fileName, setFileName] = useState("");
  const [tujuanColumn, setTujuanColumn] = useState("");
  const [parsing, setParsing] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setTemplateId(templates[0]?.id ?? "");
    setSignerId(data.signers[0]?.official_id ?? "");
    setTanggal(todayWibIso());
    setJudul("");
    setSifat("Biasa");
    setSheet(null);
    setFileName("");
    setTujuanColumn("");
    setFormError("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const template = templates.find((t) => t.id === templateId);

  const rowIssues = useMemo(() => {
    if (!sheet || !template) return [];
    return sheet.rows.map((row) => {
      const values = { ...row, TANGGAL_SURAT: "x" };
      const missing = findMissingVariables(`${template.perihal_default}\n${template.isi_template}`, values);
      if (tujuanColumn && !(row[tujuanColumn] || "").trim()) missing.push(tujuanColumn);
      return Array.from(new Set(missing));
    });
  }, [sheet, template, tujuanColumn]);

  const unknownVariables = useMemo(() => {
    if (!sheet || !template) return [];
    const known = new Set([...sheet.headers, "TANGGAL_SURAT"]);
    return findMissingVariables(`${template.perihal_default}\n${template.isi_template}`, {}).filter(
      (name) => !known.has(name)
    );
  }, [sheet, template]);

  const incompleteCount = rowIssues.filter((issues) => issues.length > 0).length;

  const handleExcel = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    event.target.value = "";
    if (!picked) return;
    setParsing(true);
    const parsed = await parseExcel(picked);
    setParsing(false);
    if (!parsed) return;
    setSheet(parsed);
    setFileName(picked.name);
    setTujuanColumn(parsed.headers.includes("KEPADA") ? "KEPADA" : parsed.headers[0] ?? "");
    if (!judul) setJudul(picked.name.replace(/\.xlsx$/i, ""));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!template || !signerId || !judul.trim() || !sheet || sheet.rows.length === 0 || !tujuanColumn) {
      setFormError("Lengkapi template, pejabat, judul batch, dan berkas Excel berisi data.");
      return;
    }
    if (unknownVariables.length > 0) {
      setFormError(`Kolom Excel untuk variabel ${unknownVariables.join(", ")} tidak ditemukan. Sesuaikan judul kolom atau template.`);
      return;
    }
    const ok = await mutate({
      action: "create_batch",
      data: {
        template_id: template.id,
        signer_official_id: signerId,
        tanggal_surat: tanggal,
        judul,
        tujuan_column: tujuanColumn,
        sifat,
        rows: sheet.rows,
      },
    });
    if (ok) onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Surat Massal dari Excel"
      description="Satu baris Excel menjadi satu draft surat. Semua surat dalam batch berbagi satu nomor induk dengan sub-nomor berurutan."
      maxWidthClass="max-w-5xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Template *"
            value={templateId}
            onChange={(e) => setTemplateId(e.target.value)}
            options={templates.map((t) => ({ value: t.id, label: `${t.kode} — ${t.nama}` }))}
          />
          <Select
            label="Pejabat Penandatangan *"
            value={signerId}
            onChange={(e) => setSignerId(e.target.value)}
            options={data.signers.map((s) => ({ value: s.official_id, label: `${s.full_name} — ${s.position_title}` }))}
          />
          <Input label="Judul Batch *" value={judul} onChange={(e) => setJudul(e.target.value)} maxLength={200} hint="Contoh: Surat Observasi Semester Ganjil 2026." />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Tanggal Surat *" type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
            <Select
              label="Sifat"
              value={sifat}
              onChange={(e) => setSifat(e.target.value as SuratSifat)}
              options={(["Biasa", "Penting", "Segera"] as SuratSifat[]).map((s) => ({ value: s, label: s }))}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex min-h-[44px] items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-100 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
            <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
            {parsing ? "Membaca Excel..." : sheet ? "Ganti Berkas Excel" : "Pilih Berkas Excel (.xlsx)"}
            <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={handleExcel} disabled={parsing} />
          </label>
          {sheet ? (
            <span className="text-xs text-slate-700 dark:text-slate-300">
              {fileName} · lembar &quot;{sheet.sheetName}&quot; · {sheet.rows.length} baris
            </span>
          ) : (
            <span className="text-xs text-slate-600 dark:text-slate-400">Baris pertama wajib berisi judul kolom, sama seperti sumber data mail merge.</span>
          )}
        </div>

        {sheet ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Kolom Tujuan Surat *"
                value={tujuanColumn}
                onChange={(e) => setTujuanColumn(e.target.value)}
                options={sheet.headers.map((h) => ({ value: h, label: h }))}
              />
              <div className="text-xs self-end pb-2 text-slate-700 dark:text-slate-300 space-y-1">
                <p>
                  Siap: <span className="font-semibold">{sheet.rows.length - incompleteCount}</span> · Belum lengkap:{" "}
                  <span className="font-semibold text-amber-800 dark:text-amber-300">{incompleteCount}</span>
                </p>
                <p className="text-slate-600 dark:text-slate-400">Surat yang belum lengkap tetap dibuat sebagai draft dan dapat dilengkapi satu per satu.</p>
              </div>
            </div>
            <div className="overflow-auto max-h-80 rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  <tr>
                    <th className="px-2 py-2 text-left font-semibold">Sub</th>
                    {sheet.headers.slice(0, 5).map((h) => (
                      <th key={h} className="px-2 py-2 text-left font-semibold whitespace-nowrap">{h}</th>
                    ))}
                    <th className="px-2 py-2 text-left font-semibold">Kekurangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-900 dark:text-slate-100">
                  {sheet.rows.slice(0, PREVIEW_LIMIT).map((row, index) => (
                    <tr key={index}>
                      <td className="px-2 py-1.5 font-mono">{index + 1}</td>
                      {sheet.headers.slice(0, 5).map((h) => (
                        <td key={h} className="px-2 py-1.5 max-w-[14rem] truncate">{row[h] || "-"}</td>
                      ))}
                      <td className="px-2 py-1.5 text-amber-800 dark:text-amber-300">{rowIssues[index]?.join(", ") || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {sheet.rows.length > PREVIEW_LIMIT ? (
              <p className="text-xs text-slate-600 dark:text-slate-400">Menampilkan {PREVIEW_LIMIT} baris pertama dari {sheet.rows.length}.</p>
            ) : null}
          </>
        ) : null}

        <FormError message={formError} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" disabled={busy || parsing || !sheet}>
            Buat {sheet ? sheet.rows.length : 0} Draft
          </Button>
        </div>
      </form>
    </Modal>
  );
}
