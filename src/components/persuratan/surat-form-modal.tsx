"use client";

import React, { useEffect, useMemo, useState } from "react";
import { FileUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { FormError, TextareaField } from "@/components/persuratan/form-fields";
import { formatTanggalIndonesia } from "@/lib/persuratan/numbering";
import { applyTemplateVariables, extractTemplateVariables, PAGE_BREAK_MARKER } from "@/lib/persuratan/template";
import type { UploadedFileInfo } from "@/lib/persuratan/use-persuratan";
import type {
  PersuratanData,
  QrPosition,
  SuratDokumen,
  SuratSifat,
  SuratSourceMode,
} from "@/types/persuratan";

const SIFAT_OPTIONS: SuratSifat[] = ["Biasa", "Penting", "Segera"];
const DEFAULT_QR: QrPosition = { page: 1, x_percent: 70, y_percent: 80, size_mm: 28 };

function todayWibIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

interface SuratFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: PersuratanData;
  editing: SuratDokumen | null;
  busy: boolean;
  mutate: (body: Record<string, unknown>) => Promise<boolean>;
  uploadFile: (purpose: "surat" | "kop", file: File) => Promise<UploadedFileInfo | null>;
}

export function SuratFormModal({ isOpen, onClose, data, editing, busy, mutate, uploadFile }: SuratFormModalProps) {
  const [sourceMode, setSourceMode] = useState<SuratSourceMode>("in_app");
  const [templateId, setTemplateId] = useState("");
  const [klasifikasiId, setKlasifikasiId] = useState("");
  const [tanggal, setTanggal] = useState(todayWibIso());
  const [perihal, setPerihal] = useState("");
  const [lampiran, setLampiran] = useState("-");
  const [tujuan, setTujuan] = useState("");
  const [sifat, setSifat] = useState<SuratSifat>("Biasa");
  const [signerId, setSignerId] = useState("");
  const [content, setContent] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [file, setFile] = useState<UploadedFileInfo | null>(null);
  const [qr, setQr] = useState<QrPosition>(DEFAULT_QR);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState("");

  const activeTemplates = data.templates.filter((t) => t.is_active || t.id === editing?.template_id);
  const activeKlasifikasi = data.klasifikasi.filter((k) => k.is_active || k.id === editing?.klasifikasi_id);

  useEffect(() => {
    if (!isOpen) return;
    setSourceMode(editing?.source_mode ?? "in_app");
    setTemplateId(editing?.template_id ?? "");
    setKlasifikasiId(editing?.klasifikasi_id ?? activeKlasifikasi[0]?.id ?? "");
    setTanggal(editing?.tanggal_surat ?? todayWibIso());
    setPerihal(editing?.perihal ?? "");
    setLampiran(editing?.lampiran_text ?? "-");
    setTujuan(editing?.tujuan ?? "");
    setSifat(editing?.sifat ?? "Biasa");
    setSignerId(editing?.signer_official_id ?? data.signers[0]?.official_id ?? "");
    setContent(editing?.content_body ?? "");
    setValues({});
    setFile(
      editing?.file_path && editing.file_sha256
        ? {
            path: editing.file_path,
            name: editing.file_name || "surat.pdf",
            mime: editing.file_mime || "application/pdf",
            sha256: editing.file_sha256,
          }
        : null
    );
    setQr(editing?.qr_position ?? DEFAULT_QR);
    setFormError("");
    // Form diisi ulang hanya saat dibuka; daftar referensi tidak perlu memicu reset.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editing]);

  const variables = useMemo(
    () => extractTemplateVariables(`${perihal}\n${content}`).filter((name) => name !== "TANGGAL_SURAT"),
    [perihal, content]
  );

  const applyTemplate = (id: string) => {
    setTemplateId(id);
    const template = data.templates.find((t) => t.id === id);
    if (!template) return;
    setKlasifikasiId(template.klasifikasi_id);
    setPerihal(template.perihal_default);
    setContent(template.isi_template);
    setValues({});
  };

  const handlePdf = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    event.target.value = "";
    if (!picked) return;
    setUploading(true);
    const uploaded = await uploadFile("surat", picked);
    setUploading(false);
    if (uploaded) setFile(uploaded);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!klasifikasiId || !signerId || !perihal.trim()) {
      setFormError("Klasifikasi, perihal, dan pejabat penandatangan wajib diisi.");
      return;
    }
    if (sourceMode === "upload" && !file) {
      setFormError("Unggah berkas PDF surat terlebih dahulu.");
      return;
    }
    const filled = { ...values, TANGGAL_SURAT: formatTanggalIndonesia(tanggal) };
    const payload = {
      source_mode: sourceMode,
      klasifikasi_id: klasifikasiId,
      template_id: templateId || null,
      tanggal_surat: tanggal,
      perihal: applyTemplateVariables(perihal, filled),
      lampiran_text: lampiran,
      tujuan,
      sifat,
      signer_official_id: signerId,
      content_body: sourceMode === "in_app" ? applyTemplateVariables(content, filled) : "",
      qr_position: qr,
      file_path: file?.path ?? null,
      file_name: file?.name ?? null,
      file_mime: file?.mime ?? null,
      file_sha256: file?.sha256 ?? null,
    };
    const ok = await mutate(
      editing ? { action: "update_surat", id: editing.id, data: payload } : { action: "create_surat", data: payload }
    );
    if (ok) onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editing ? "Ubah Draft Surat" : "Buat Surat Keluar"}
      description="Nomor surat dan QR TTE dibuat otomatis saat pejabat menyetujui."
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {editing?.catatan_revisi ? (
          <p className="px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <span className="font-semibold">Catatan revisi pejabat:</span> {editing.catatan_revisi}
          </p>
        ) : null}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Cara Membuat"
            value={sourceMode}
            onChange={(e) => setSourceMode(e.target.value as SuratSourceMode)}
            options={[
              { value: "in_app", label: "Tulis di aplikasi (template)" },
              { value: "upload", label: "Unggah PDF jadi" },
            ]}
          />
          {sourceMode === "in_app" ? (
            <Select
              label="Template"
              value={templateId}
              onChange={(e) => applyTemplate(e.target.value)}
              options={[
                { value: "", label: "(Tanpa template)" },
                ...activeTemplates.map((t) => ({ value: t.id, label: `${t.kode} — ${t.nama}` })),
              ]}
            />
          ) : (
            <div />
          )}
          <Select
            label="Klasifikasi *"
            value={klasifikasiId}
            onChange={(e) => setKlasifikasiId(e.target.value)}
            options={activeKlasifikasi.map((k) => ({ value: k.id, label: `${k.kode} — ${k.nama}` }))}
          />
          <Select
            label="Pejabat Penandatangan *"
            value={signerId}
            onChange={(e) => setSignerId(e.target.value)}
            options={data.signers.map((s) => ({ value: s.official_id, label: `${s.full_name} — ${s.position_title}` }))}
          />
          <Input label="Tanggal Surat *" type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
          <Select
            label="Sifat"
            value={sifat}
            onChange={(e) => setSifat(e.target.value as SuratSifat)}
            options={SIFAT_OPTIONS.map((s) => ({ value: s, label: s }))}
          />
        </div>
        <Input label="Perihal *" value={perihal} onChange={(e) => setPerihal(e.target.value)} maxLength={280} />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input label="Lampiran" value={lampiran} onChange={(e) => setLampiran(e.target.value)} maxLength={80} />
          <div className="sm:col-span-2">
            <Input
              label="Tujuan"
              value={tujuan}
              onChange={(e) => setTujuan(e.target.value)}
              maxLength={300}
              hint="Dipakai untuk pencarian dan buku agenda, misalnya Kepala SMPN 1 Gambiran."
            />
          </div>
        </div>

        {sourceMode === "in_app" ? (
          <>
            {variables.length > 0 ? (
              <fieldset className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-3">
                <legend className="px-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Isi Variabel Template
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {variables.map((name) => (
                    <Input
                      key={name}
                      label={name}
                      value={values[name] ?? ""}
                      onChange={(e) => setValues((prev) => ({ ...prev, [name]: e.target.value }))}
                    />
                  ))}
                </div>
              </fieldset>
            ) : null}
            <TextareaField
              label="Isi Surat"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={12}
              mono
              hint={`Variabel yang dikosongkan tetap tertulis {{NAMA}} dan surat belum bisa diajukan. Pisahkan halaman dengan baris ${PAGE_BREAK_MARKER}.`}
            />
          </>
        ) : (
          <fieldset className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-3">
            <legend className="px-1 text-xs font-semibold text-slate-700 dark:text-slate-300">Berkas PDF &amp; Posisi QR</legend>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex min-h-[44px] items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-100 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                <FileUp className="w-4 h-4" aria-hidden="true" />
                {uploading ? "Mengunggah..." : file ? "Ganti PDF" : "Pilih PDF (maks. 5 MB)"}
                <input type="file" accept="application/pdf" className="sr-only" onChange={handlePdf} disabled={uploading} />
              </label>
              {file ? <span className="text-xs text-slate-700 dark:text-slate-300 break-all">{file.name}</span> : null}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              QR dibubuhkan ke PDF saat disetujui. Posisi dihitung dari pojok kiri atas halaman. Sisakan ruang kosong di atas nama pejabat.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Input label="Halaman" type="number" min={1} max={200} value={qr.page} onChange={(e) => setQr((p) => ({ ...p, page: Number(e.target.value) || 1 }))} />
              <Input label="Dari kiri (%)" type="number" min={0} max={100} value={qr.x_percent} onChange={(e) => setQr((p) => ({ ...p, x_percent: Number(e.target.value) || 0 }))} />
              <Input label="Dari atas (%)" type="number" min={0} max={100} value={qr.y_percent} onChange={(e) => setQr((p) => ({ ...p, y_percent: Number(e.target.value) || 0 }))} />
              <Input label="Ukuran (mm)" type="number" min={15} max={50} value={qr.size_mm} onChange={(e) => setQr((p) => ({ ...p, size_mm: Number(e.target.value) || 28 }))} />
            </div>
          </fieldset>
        )}

        <FormError message={formError} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" disabled={busy || uploading}>
            Simpan Draft
          </Button>
        </div>
      </form>
    </Modal>
  );
}
