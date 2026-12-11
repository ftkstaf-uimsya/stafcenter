"use client";

import React, { useState } from "react";
import { JENIS_TA_LABELS, JENIS_TA_LIST, PRODI_OPTIONS, isJenisTa, isProdi, tahunMasukOptions } from "@/lib/tugas-akhir/requirements";
import type { MutationResult, TaMutation } from "@/lib/tugas-akhir/use-tugas-akhir";
import { MAX_JUDUL, MAX_KOMENTAR } from "@/lib/tugas-akhir/validate";
import { FormError, TextArea } from "@/components/inventaris-ftk/shared";
import { STATUS_FIELDS } from "@/components/tugas-akhir/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import type { TaMahasiswa, TaMahasiswaInput } from "@/types/tugas-akhir";

interface MahasiswaFormModalProps {
  /** null = tambah data baru. */
  mahasiswa: TaMahasiswa | null;
  busy: boolean;
  mutate: (mutation: TaMutation) => Promise<MutationResult>;
  onClose: () => void;
}

const EMPTY_FORM: TaMahasiswaInput = {
  nim: "",
  nis: "",
  nama: "",
  tahun_masuk: null,
  prodi: null,
  jenis_ta: null,
  judul: null,
  ujian_seminar: false,
  revisi_seminar: false,
  ujian_ta: false,
  revisi_ta: false,
  validasi_ijazah: false,
  komentar: null,
};

/** Dipasang hanya saat terbuka, jadi state awal cukup dibaca sekali. */
export function MahasiswaFormModal({ mahasiswa, busy, mutate, onClose }: MahasiswaFormModalProps) {
  const [form, setForm] = useState<TaMahasiswaInput>(mahasiswa ?? EMPTY_FORM);
  const [error, setError] = useState("");

  const set = <K extends keyof TaMahasiswaInput>(key: K, value: TaMahasiswaInput[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  // Angkatan lama dari impor bisa di luar 6 tahun terakhir; tetap harus muncul sebagai pilihan.
  const years = tahunMasukOptions();
  if (form.tahun_masuk && !years.includes(form.tahun_masuk)) years.push(form.tahun_masuk);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    const result = await mutate(
      mahasiswa
        ? { action: "update_mahasiswa", id: mahasiswa.id, data: form }
        : { action: "create_mahasiswa", data: form }
    );
    if (result.ok) onClose();
    else setError(result.error);
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={mahasiswa ? "Edit Data Mahasiswa" : "Tambah Data Mahasiswa"}
      description="NIM dan NIS dipakai mahasiswa untuk masuk ke halaman cek status."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input label="NIM *" required value={form.nim} onChange={(e) => set("nim", e.target.value)} />
          <Input label="NIS *" required value={form.nis} onChange={(e) => set("nis", e.target.value)} />
        </div>
        <Input label="Nama *" required value={form.nama} onChange={(e) => set("nama", e.target.value)} />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Select
            label="Tahun Masuk"
            searchable={false}
            value={form.tahun_masuk ?? ""}
            onChange={(e) => set("tahun_masuk", e.target.value ? Number(e.target.value) : null)}
            options={[{ value: "", label: "Belum diisi" }, ...years.map((y) => ({ value: String(y), label: String(y) }))]}
          />
          <Select
            label="Program Studi"
            searchable={false}
            value={form.prodi ?? ""}
            onChange={(e) => set("prodi", isProdi(e.target.value) ? e.target.value : null)}
            options={[{ value: "", label: "Belum diisi" }, ...PRODI_OPTIONS]}
          />
          <Select
            label="Jenis TA"
            searchable={false}
            value={form.jenis_ta ?? ""}
            onChange={(e) => set("jenis_ta", isJenisTa(e.target.value) ? e.target.value : null)}
            options={[
              { value: "", label: "Belum diisi" },
              ...JENIS_TA_LIST.map((jenis) => ({ value: jenis, label: JENIS_TA_LABELS[jenis] })),
            ]}
          />
        </div>
        <TextArea
          id="ta-judul"
          label="Judul"
          rows={2}
          maxLength={MAX_JUDUL}
          value={form.judul ?? ""}
          onChange={(value) => set("judul", value || null)}
        />
        <fieldset>
          <legend className="text-sm font-medium text-slate-900 dark:text-slate-100">Status (centang bila sudah)</legend>
          <div className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {STATUS_FIELDS.map(({ key, label }) => (
              <label
                key={key}
                className="flex items-center gap-3 min-h-[44px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={form[key]}
                  onChange={(e) => set(key, e.target.checked)}
                  className="w-5 h-5 accent-campus-navy dark:accent-sky-400"
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <TextArea
          id="ta-komentar"
          label="Komentar (terlihat oleh mahasiswa)"
          rows={2}
          maxLength={MAX_KOMENTAR}
          value={form.komentar ?? ""}
          onChange={(value) => set("komentar", value || null)}
        />
        <FormError message={error} />
        <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Batal
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Menyimpan..." : "Simpan"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
