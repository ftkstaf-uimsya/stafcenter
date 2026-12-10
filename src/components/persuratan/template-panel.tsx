"use client";

import React, { useMemo, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { FormError, SectionCard, TextareaField } from "@/components/persuratan/form-fields";
import { extractTemplateVariables, PAGE_BREAK_MARKER } from "@/lib/persuratan/template";
import type { PersuratanData, SuratTemplate, SuratTemplateTarget } from "@/types/persuratan";

const TARGET_OPTIONS: { value: SuratTemplateTarget; label: string }[] = [
  { value: "umum", label: "Umum" },
  { value: "mahasiswa", label: "Mahasiswa" },
  { value: "dosen", label: "Dosen" },
];

interface PanelProps {
  data: PersuratanData;
  busy: boolean;
  mutate: (body: Record<string, unknown>) => Promise<boolean>;
}

export function TemplatePanel({ data, busy, mutate }: PanelProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SuratTemplate | null>(null);
  const [deleting, setDeleting] = useState<SuratTemplate | null>(null);
  const [kode, setKode] = useState("");
  const [nama, setNama] = useState("");
  const [klasifikasiId, setKlasifikasiId] = useState("");
  const [target, setTarget] = useState<SuratTemplateTarget>("umum");
  const [perihal, setPerihal] = useState("");
  const [isi, setIsi] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState("");

  const klasifikasiById = useMemo(
    () => new Map(data.klasifikasi.map((k) => [k.id, k])),
    [data.klasifikasi]
  );
  const variables = useMemo(() => extractTemplateVariables(`${perihal}\n${isi}`), [perihal, isi]);

  const openForm = (row: SuratTemplate | null) => {
    setEditing(row);
    setKode(row?.kode ?? "");
    setNama(row?.nama ?? "");
    setKlasifikasiId(row?.klasifikasi_id ?? data.klasifikasi[0]?.id ?? "");
    setTarget(row?.target ?? "umum");
    setPerihal(row?.perihal_default ?? "");
    setIsi(row?.isi_template ?? "");
    setIsActive(row?.is_active ?? true);
    setFormError("");
    setFormOpen(true);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!kode.trim() || !nama.trim() || !klasifikasiId || !isi.trim()) {
      setFormError("Kode, nama, klasifikasi, dan isi template wajib diisi.");
      return;
    }
    const ok = await mutate({
      action: "upsert_template",
      id: editing?.id,
      data: {
        kode,
        nama,
        klasifikasi_id: klasifikasiId,
        target,
        perihal_default: perihal,
        isi_template: isi,
        is_active: isActive,
      },
    });
    if (ok) setFormOpen(false);
  };

  return (
    <SectionCard
      title="Template Surat"
      description="Isi template memakai variabel {{NAMA_VARIABEL}}. Untuk surat massal, nama variabel = judul kolom Excel (spasi menjadi _)."
      actions={
        <Button onClick={() => openForm(null)} disabled={data.klasifikasi.length === 0}>
          <Plus className="w-4 h-4" aria-hidden="true" />
          Tambah Template
        </Button>
      }
    >
      {data.klasifikasi.length === 0 ? (
        <p className="mb-4 text-xs text-amber-800 dark:text-amber-300">
          Tambahkan klasifikasi surat terlebih dahulu sebelum membuat template.
        </p>
      ) : null}
      <DataTable
        data={data.templates}
        rowKey={(row) => row.id}
        emptyTitle="Belum ada template"
        emptyDescription="Buat template dari surat yang biasa dipakai, misalnya surat pengantar observasi."
        columns={[
          { key: "kode", header: "Kode", render: (row) => <span className="font-mono font-semibold">{row.kode}</span> },
          { key: "nama", header: "Nama", render: (row) => row.nama },
          {
            key: "klasifikasi",
            header: "Klasifikasi",
            render: (row) => (
              <span className="font-mono text-xs">{klasifikasiById.get(row.klasifikasi_id)?.kode ?? "-"}</span>
            ),
          },
          {
            key: "variabel",
            header: "Variabel",
            render: (row) => (
              <span className="text-xs text-slate-600 dark:text-slate-400">
                {extractTemplateVariables(`${row.perihal_default}\n${row.isi_template}`).join(", ") || "-"}
              </span>
            ),
          },
          {
            key: "status",
            header: "Status",
            render: (row) => (
              <Badge tone={row.is_active ? "success" : "neutral"}>{row.is_active ? "Aktif" : "Nonaktif"}</Badge>
            ),
          },
          {
            key: "aksi",
            header: "Aksi",
            className: "text-right",
            render: (row) => (
              <div className="flex justify-end gap-1">
                <Button variant="ghost" size="sm" onClick={() => openForm(row)} aria-label={`Ubah template ${row.kode}`}>
                  <Pencil className="w-4 h-4" aria-hidden="true" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setDeleting(row)} aria-label={`Hapus template ${row.kode}`}>
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </Button>
              </div>
            ),
          },
        ]}
      />

      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Ubah Template" : "Tambah Template"}
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label="Kode *" value={kode} onChange={(e) => setKode(e.target.value)} className="font-mono" maxLength={40} />
            <div className="sm:col-span-2">
              <Input label="Nama Template *" value={nama} onChange={(e) => setNama(e.target.value)} maxLength={160} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Klasifikasi *"
              value={klasifikasiId}
              onChange={(e) => setKlasifikasiId(e.target.value)}
              options={data.klasifikasi.map((k) => ({ value: k.id, label: `${k.kode} — ${k.nama}` }))}
            />
            <Select
              label="Sasaran"
              value={target}
              onChange={(e) => setTarget(e.target.value as SuratTemplateTarget)}
              options={TARGET_OPTIONS}
            />
          </div>
          <Input
            label="Perihal Bawaan"
            value={perihal}
            onChange={(e) => setPerihal(e.target.value)}
            maxLength={280}
            hint="Boleh memakai variabel, misalnya Pengantar Observasi a.n. {{NAMA}}."
          />
          <TextareaField
            label="Isi Surat *"
            value={isi}
            onChange={(e) => setIsi(e.target.value)}
            rows={14}
            mono
            hint={`Ditulis mulai dari "Kepada Yth." sampai salam penutup. Kop, nomor, dan blok tanda tangan dibuat otomatis. Baris data seperti "Nama  : {{NAMA}}" (dua spasi sebelum titik dua) dibuat rata otomatis. Pisahkan halaman dengan baris ${PAGE_BREAK_MARKER}. {{TANGGAL_SURAT}} terisi otomatis.`}
          />
          <p className="text-xs text-slate-700 dark:text-slate-300">
            Variabel terdeteksi:{" "}
            <span className="font-mono">{variables.length > 0 ? variables.join(", ") : "tidak ada"}</span>
          </p>
          <label className="flex items-center gap-2 text-sm text-slate-900 dark:text-slate-100">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="w-4 h-4 accent-[#1E3A5F]" />
            Template aktif
          </label>
          <FormError message={formError} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={busy}>
              Simpan
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDeleteModal
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Hapus Template"
        targetBadge={deleting?.kode}
        targetName={deleting?.nama ?? ""}
        impactNotes={["Surat yang sudah dibuat dari template ini tetap utuh."]}
        isSubmitting={busy}
        onConfirm={async () => {
          if (!deleting) return;
          const ok = await mutate({ action: "delete_template", id: deleting.id });
          if (ok) setDeleting(null);
        }}
      />
    </SectionCard>
  );
}
