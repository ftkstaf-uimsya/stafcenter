"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, CheckCircle2, ClipboardCheck, FileText, type LucideIcon } from "lucide-react";
import { compressPhotoIfNeeded } from "@/lib/media/compress-image";
import { ApiError, errorMessage, postJson } from "@/lib/tugas-akhir/api-client";
import {
  BERKAS_ACCEPT,
  BERKAS_INVALID_MESSAGE,
  BERKAS_MIME,
  JENIS_TA_LABELS,
  JENIS_UJIAN,
  JENIS_UJIAN_LIST,
  PRODI_OPTIONS,
  SYARAT_BERKAS,
  isValidBerkas,
  tahunMasukOptions,
} from "@/lib/tugas-akhir/requirements";
import { FormError } from "@/components/inventaris-ftk/shared";
import { LINK_BUTTON_CLASS, PUBLIC_CARD_CLASS, PublicPage } from "@/components/tugas-akhir/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { JenisUjian, SyaratKey } from "@/types/tugas-akhir";

// Dokumen A4 tetap terbaca pada sisi panjang 2200 px.
const COMPRESS_MAX_DIMENSION = 2200;

const UJIAN_ICON: Record<JenisUjian, LucideIcon> = {
  seminar_proposal: FileText,
  ujian_komprehensif: ClipboardCheck,
  seminar_buku: BookOpen,
};

const EMPTY_IDENTITY = { nama: "", nim: "", nis: "", tahun_masuk: "", prodi: "" };

interface UploadedFile {
  path: string;
  name: string;
}

async function uploadBerkas(key: SyaratKey, original: File): Promise<UploadedFile> {
  const file = await compressPhotoIfNeeded(original, COMPRESS_MAX_DIMENSION);
  const { path, url } = await postJson<{ path: string; url: string }>("/api/tugas-akhir/public/upload-url", {
    key,
    name: file.name,
    size: file.size,
  });
  const res = await fetch(url, { method: "PUT", headers: { "Content-Type": BERKAS_MIME }, body: file });
  if (!res.ok) throw new Error(`Berkas "${original.name}" gagal diunggah. Periksa koneksi lalu kirim ulang.`);
  return { path, name: original.name };
}

function FileField({
  label,
  file,
  error,
  disabled,
  onChange,
}: {
  label: string;
  file: File | undefined;
  error: string | undefined;
  disabled: boolean;
  onChange: (file: File | undefined) => void;
}) {
  const id = React.useId();
  return (
    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
      <label htmlFor={id} className="flex items-start gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
        {file ? (
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
        ) : null}
        {label} *
      </label>
      <input
        id={id}
        type="file"
        accept={BERKAS_ACCEPT}
        disabled={disabled}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(e) => onChange(e.target.files?.[0])}
        className="block w-full min-h-[44px] text-xs text-slate-700 dark:text-slate-300 file:mr-3 file:min-h-[44px] file:px-3 file:rounded-lg file:border file:border-slate-300 dark:file:border-slate-600 file:bg-white dark:file:bg-slate-800 file:text-slate-900 dark:file:text-slate-100 file:font-semibold"
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function RegistrationForm({ jenis, onBack, onDone }: { jenis: JenisUjian; onBack: () => void; onDone: () => void }) {
  const [identity, setIdentity] = useState(EMPTY_IDENTITY);
  const [files, setFiles] = useState<Partial<Record<SyaratKey, File>>>({});
  const [fileErrors, setFileErrors] = useState<Partial<Record<SyaratKey, string>>>({});
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  // Berkas yang sudah terunggah tidak dikirim ulang saat mahasiswa mencoba lagi.
  const uploaded = useRef(new Map<File, UploadedFile>());
  const sending = progress !== null;

  const setField = (key: keyof typeof EMPTY_IDENTITY, value: string) =>
    setIdentity((prev) => ({ ...prev, [key]: value }));

  const pickFile = (key: SyaratKey, file: File | undefined) => {
    const invalid = file !== undefined && !isValidBerkas(file.name, file.size);
    setFiles((prev) => ({ ...prev, [key]: invalid ? undefined : file }));
    setFileErrors((prev) => ({ ...prev, [key]: invalid ? BERKAS_INVALID_MESSAGE : undefined }));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    const missing = SYARAT_BERKAS.filter(({ key }) => !files[key]);
    if (missing.length > 0) {
      setFileErrors(Object.fromEntries(missing.map(({ key }) => [key, "Berkas ini belum dipilih."])));
      setError(`Lengkapi ${missing.length} berkas yang belum dipilih.`);
      return;
    }

    setProgress(0);
    try {
      const berkas: Partial<Record<SyaratKey, UploadedFile>> = {};
      for (const [index, { key }] of SYARAT_BERKAS.entries()) {
        const file = files[key];
        if (!file) continue;
        const result = uploaded.current.get(file) ?? (await uploadBerkas(key, file));
        uploaded.current.set(file, result);
        berkas[key] = result;
        setProgress(index + 1);
      }
      await postJson("/api/tugas-akhir/public/submit", { ...identity, jenis_ujian: jenis, berkas });
      onDone();
    } catch (err) {
      // Galat server setelah berkas dipindahkan menghapus berkasnya, jadi harus diunggah ulang.
      if (err instanceof ApiError && err.status >= 500) uploaded.current.clear();
      setError(errorMessage(err, "Pendaftaran gagal dikirim."));
    } finally {
      setProgress(null);
    }
  };

  return (
    <form onSubmit={submit} className={`${PUBLIC_CARD_CLASS} space-y-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">{JENIS_UJIAN[jenis].label}</h2>
        <Button type="button" variant="outline" size="sm" disabled={sending} onClick={onBack}>
          Ganti Jenis Ujian
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <Input
            label="Nama *"
            required
            autoComplete="name"
            value={identity.nama}
            onChange={(e) => setField("nama", e.target.value)}
          />
        </div>
        <Input label="NIM *" required value={identity.nim} onChange={(e) => setField("nim", e.target.value)} />
        <Input label="NIS *" required value={identity.nis} onChange={(e) => setField("nis", e.target.value)} />
        <Select
          label="Tahun Masuk *"
          required
          searchable={false}
          value={identity.tahun_masuk}
          onChange={(e) => setField("tahun_masuk", e.target.value)}
          options={[
            { value: "", label: "Pilih tahun" },
            ...tahunMasukOptions().map((y) => ({ value: String(y), label: String(y) })),
          ]}
        />
        <Select
          label="Program Studi *"
          required
          searchable={false}
          value={identity.prodi}
          onChange={(e) => setField("prodi", e.target.value)}
          options={[{ value: "", label: "Pilih prodi" }, ...PRODI_OPTIONS]}
        />
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-bold text-slate-900 dark:text-slate-100">
          Berkas Persyaratan (JPG, maksimal 10 MB per berkas)
        </legend>
        {SYARAT_BERKAS.map(({ key, label }) => (
          <FileField
            key={key}
            label={label}
            file={files[key]}
            error={fileErrors[key]}
            disabled={sending}
            onChange={(file) => pickFile(key, file)}
          />
        ))}
      </fieldset>

      <FormError message={error} />
      <div className="flex flex-wrap items-center justify-end gap-3">
        <p role="status" className="text-sm text-slate-700 dark:text-slate-300">
          {!sending
            ? ""
            : progress < SYARAT_BERKAS.length
              ? `Mengunggah berkas: ${progress} dari ${SYARAT_BERKAS.length} selesai`
              : "Menyimpan pendaftaran..."}
        </p>
        <Button type="submit" disabled={sending}>
          {sending ? "Mengirim..." : "Kirim Pendaftaran"}
        </Button>
      </div>
    </form>
  );
}

export function PublicRegistrationForm() {
  const [jenis, setJenis] = useState<JenisUjian | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (done) window.scrollTo(0, 0);
  }, [done]);

  if (done) {
    return (
      <PublicPage title="Pendaftaran Seminar">
        <section role="status" className={`${PUBLIC_CARD_CLASS} text-center space-y-3`}>
          <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Pendaftaran Terkirim</h2>
          <p className="text-sm text-slate-700 dark:text-slate-300">
            Staf fakultas akan memeriksa berkas Anda. Pantau hasilnya dengan NIM dan NIS.
          </p>
          <Link href="/cek-status-ta" className={LINK_BUTTON_CLASS}>
            Cek Status Tugas Akhir
          </Link>
        </section>
      </PublicPage>
    );
  }

  return (
    <PublicPage title="Pendaftaran Seminar">
      {jenis ? (
        <RegistrationForm jenis={jenis} onBack={() => setJenis(null)} onDone={() => setDone(true)} />
      ) : (
        <section aria-labelledby="pilih-jenis" className="space-y-3">
          <h2 id="pilih-jenis" className="text-base font-bold text-slate-900 dark:text-slate-100">
            Pilih jenis ujian
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {JENIS_UJIAN_LIST.map((id) => {
              const Icon = UJIAN_ICON[id];
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setJenis(id)}
                  className={`${PUBLIC_CARD_CLASS} text-left hover:border-campus-navy dark:hover:border-sky-400 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400`}
                >
                  <Icon className="w-6 h-6 text-campus-navy dark:text-sky-400" aria-hidden="true" />
                  <span className="mt-3 block text-base font-bold text-slate-900 dark:text-slate-100">
                    {JENIS_UJIAN[id].label}
                  </span>
                  <span className="block text-sm text-slate-600 dark:text-slate-400">
                    Tugas akhir {JENIS_TA_LABELS[JENIS_UJIAN[id].jenisTa].toLowerCase()}
                  </span>
                </button>
              );
            })}
          </div>
          <Link href="/cek-status-ta" className={LINK_BUTTON_CLASS}>
            Sudah mendaftar? Cek status
          </Link>
        </section>
      )}
    </PublicPage>
  );
}
