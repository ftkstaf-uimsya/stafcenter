"use client";

import React, { useState } from "react";
import { ImageUp, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { FormError, SectionCard } from "@/components/persuratan/form-fields";
import { formatNomorSurat } from "@/lib/persuratan/numbering";
import type { UploadedFileInfo } from "@/lib/persuratan/use-persuratan";
import type { KopMode, PersuratanData } from "@/types/persuratan";

interface SettingsPanelProps {
  data: PersuratanData;
  busy: boolean;
  mutate: (body: Record<string, unknown>) => Promise<boolean>;
  uploadFile: (purpose: "surat" | "kop", file: File) => Promise<UploadedFileInfo | null>;
}

const MARGIN_FIELDS = [
  { key: "margin_top_mm", label: "Atas" },
  { key: "margin_right_mm", label: "Kanan" },
  { key: "margin_bottom_mm", label: "Bawah" },
  { key: "margin_left_mm", label: "Kiri" },
] as const;

type MarginKey = (typeof MARGIN_FIELDS)[number]["key"];

function previewNomor(format: string): string {
  try {
    const today = new Date().toISOString().slice(0, 10);
    return formatNomorSurat(format, { noUrut: "188.7", kode: "B.7", tanggalIso: today });
  } catch (error) {
    return error instanceof Error ? error.message : "Format tidak valid.";
  }
}

export function SettingsPanel({ data, busy, mutate, uploadFile }: SettingsPanelProps) {
  const { settings } = data;
  const [format, setFormat] = useState(settings.default_format_nomor);
  const [tempat, setTempat] = useState(settings.tempat_surat);
  const [kopMode, setKopMode] = useState<KopMode>(settings.kop_mode);
  const [kopImagePath, setKopImagePath] = useState<string | null>(settings.kop_image_path);
  const [kopPreview, setKopPreview] = useState<string | null>(data.kopImageUrl);
  const [kopLines, setKopLines] = useState([
    settings.kop_baris_1,
    settings.kop_baris_2,
    settings.kop_baris_3,
    settings.kop_baris_4,
  ]);
  const [margins, setMargins] = useState<Record<MarginKey, number>>({
    margin_top_mm: settings.margin_top_mm,
    margin_right_mm: settings.margin_right_mm,
    margin_bottom_mm: settings.margin_bottom_mm,
    margin_left_mm: settings.margin_left_mm,
  });
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState("");

  const handleKopFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(true);
    const uploaded = await uploadFile("kop", file);
    setUploading(false);
    if (!uploaded) return;
    setKopImagePath(uploaded.path);
    setKopPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!format.includes("{NO_URUT}")) {
      setFormError("Format nomor bawaan wajib memuat {NO_URUT}.");
      return;
    }
    setFormError("");
    await mutate({
      action: "update_settings",
      data: {
        default_format_nomor: format,
        tempat_surat: tempat,
        kop_mode: kopMode,
        kop_image_path: kopImagePath,
        kop_baris_1: kopLines[0],
        kop_baris_2: kopLines[1],
        kop_baris_3: kopLines[2],
        kop_baris_4: kopLines[3],
        ...margins,
      },
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <SectionCard
        title="Penomoran"
        description="Nomor induk berlanjut sepanjang tahun untuk semua surat keluar. Surat massal memakai satu nomor induk dengan sub-nomor per baris (contoh 188.7)."
      >
        <div className="space-y-3">
          <Input
            label="Format Nomor Bawaan *"
            value={format}
            onChange={(e) => setFormat(e.target.value)}
            className="font-mono"
            maxLength={160}
            hint="Placeholder: {NO_URUT} {KODE} {BULAN_ROMAWI} {BULAN} {TAHUN}. Teks lain (misal 51.2.12/…/UIMSYA/FTK) ditulis apa adanya."
          />
          <p className="text-xs text-slate-700 dark:text-slate-300">
            Contoh hasil: <span className="font-mono font-semibold">{previewNomor(format)}</span>
          </p>
          <Input
            label="Tempat Surat"
            value={tempat}
            onChange={(e) => setTempat(e.target.value)}
            maxLength={80}
            hint="Ditulis sebelum tanggal di atas tanda tangan, misalnya Blokagung."
          />
        </div>
      </SectionCard>

      <SectionCard title="Kop Surat" description="Kop gambar dipasang selebar area tulis di halaman pertama.">
        <div className="space-y-4">
          <Select
            label="Jenis Kop"
            value={kopMode}
            onChange={(e) => setKopMode(e.target.value as KopMode)}
            options={[
              { value: "gambar", label: "Gambar kop (PNG/JPG)" },
              { value: "teks", label: "Teks kop" },
            ]}
          />
          {kopMode === "gambar" ? (
            <div className="space-y-3">
              {kopPreview ? (
                // eslint-disable-next-line @next/next/no-img-element -- pratinjau berkas lokal / signed URL privat
                <img src={kopPreview} alt="Pratinjau kop surat" className="w-full max-w-2xl border border-slate-200 dark:border-slate-700 rounded-lg bg-white" />
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-400">Belum ada gambar kop.</p>
              )}
              <label className="inline-flex min-h-[44px] items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-100 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                <ImageUp className="w-4 h-4" aria-hidden="true" />
                {uploading ? "Mengunggah..." : "Unggah Gambar Kop"}
                <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={handleKopFile} disabled={uploading} />
              </label>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {["Baris 1 (universitas)", "Baris 2 (fakultas)", "Baris 3 (alamat)", "Baris 4 (kontak)"].map((label, index) => (
                <Input
                  key={label}
                  label={label}
                  value={kopLines[index]}
                  onChange={(e) =>
                    setKopLines((prev) => prev.map((line, i) => (i === index ? e.target.value : line)))
                  }
                  maxLength={index < 2 ? 160 : 200}
                />
              ))}
            </div>
          )}
        </div>
      </SectionCard>

      <SectionCard title="Margin Halaman (mm)" description="Berlaku untuk pratinjau dan cetak surat dari aplikasi.">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {MARGIN_FIELDS.map((field) => (
            <Input
              key={field.key}
              label={field.label}
              type="number"
              min={5}
              max={50}
              value={margins[field.key]}
              onChange={(e) =>
                setMargins((prev) => ({ ...prev, [field.key]: Number(e.target.value) || 0 }))
              }
            />
          ))}
        </div>
      </SectionCard>

      <FormError message={formError} />
      <div className="flex justify-end">
        <Button type="submit" disabled={busy || uploading}>
          <Save className="w-4 h-4" aria-hidden="true" />
          Simpan Pengaturan
        </Button>
      </div>
    </form>
  );
}
