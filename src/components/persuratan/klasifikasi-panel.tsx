"use client";

import React, { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { FormError, SectionCard } from "@/components/persuratan/form-fields";
import type { PersuratanData, SuratKlasifikasi } from "@/types/persuratan";

interface PanelProps {
  data: PersuratanData;
  busy: boolean;
  mutate: (body: Record<string, unknown>) => Promise<boolean>;
}

export function KlasifikasiPanel({ data, busy, mutate }: PanelProps) {
  const [editing, setEditing] = useState<SuratKlasifikasi | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<SuratKlasifikasi | null>(null);
  const [kode, setKode] = useState("");
  const [nama, setNama] = useState("");
  const [formatNomor, setFormatNomor] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState("");

  const openForm = (row: SuratKlasifikasi | null) => {
    setEditing(row);
    setKode(row?.kode ?? "");
    setNama(row?.nama ?? "");
    setFormatNomor(row?.format_nomor ?? "");
    setIsActive(row?.is_active ?? true);
    setFormError("");
    setFormOpen(true);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!kode.trim() || !nama.trim()) {
      setFormError("Kode dan nama klasifikasi wajib diisi.");
      return;
    }
    if (formatNomor.trim() && !formatNomor.includes("{NO_URUT}")) {
      setFormError("Format nomor wajib memuat {NO_URUT}, atau kosongkan untuk memakai format bawaan.");
      return;
    }
    const ok = await mutate({
      action: "upsert_klasifikasi",
      id: editing?.id,
      data: { kode, nama, format_nomor: formatNomor, is_active: isActive },
    });
    if (ok) setFormOpen(false);
  };

  return (
    <SectionCard
      title="Klasifikasi Surat"
      description="Kode klasifikasi masuk ke nomor surat lewat {KODE}. Format khusus mengganti format bawaan untuk klasifikasi ini."
      actions={
        <Button onClick={() => openForm(null)}>
          <Plus className="w-4 h-4" aria-hidden="true" />
          Tambah Klasifikasi
        </Button>
      }
    >
      <DataTable
        data={data.klasifikasi}
        rowKey={(row) => row.id}
        emptyTitle="Belum ada klasifikasi"
        emptyDescription="Tambahkan kode klasifikasi surat fakultas, misalnya B.7 untuk surat pengantar observasi."
        columns={[
          {
            key: "kode",
            header: "Kode",
            render: (row) => <span className="font-mono font-semibold">{row.kode}</span>,
          },
          { key: "nama", header: "Nama", render: (row) => row.nama },
          {
            key: "format",
            header: "Format Nomor",
            render: (row) => (
              <span className="font-mono text-xs">{row.format_nomor || "(format bawaan)"}</span>
            ),
          },
          {
            key: "status",
            header: "Status",
            render: (row) => (
              <Badge tone={row.is_active ? "success" : "neutral"}>
                {row.is_active ? "Aktif" : "Nonaktif"}
              </Badge>
            ),
          },
          {
            key: "aksi",
            header: "Aksi",
            className: "text-right",
            render: (row) => (
              <div className="flex justify-end gap-1">
                <Button variant="ghost" size="sm" onClick={() => openForm(row)} aria-label={`Ubah klasifikasi ${row.kode}`}>
                  <Pencil className="w-4 h-4" aria-hidden="true" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setDeleting(row)} aria-label={`Hapus klasifikasi ${row.kode}`}>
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
        title={editing ? "Ubah Klasifikasi" : "Tambah Klasifikasi"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label="Kode *" value={kode} onChange={(e) => setKode(e.target.value)} className="font-mono" maxLength={30} />
            <div className="sm:col-span-2">
              <Input label="Nama Klasifikasi *" value={nama} onChange={(e) => setNama(e.target.value)} maxLength={160} />
            </div>
          </div>
          <Input
            label="Format Nomor Khusus"
            value={formatNomor}
            onChange={(e) => setFormatNomor(e.target.value)}
            className="font-mono"
            maxLength={160}
            hint="Kosongkan untuk memakai format bawaan. Placeholder: {NO_URUT} {KODE} {BULAN_ROMAWI} {BULAN} {TAHUN}."
          />
          <label className="flex items-center gap-2 text-sm text-slate-900 dark:text-slate-100">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="w-4 h-4 accent-[#1E3A5F]" />
            Klasifikasi aktif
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
        title="Hapus Klasifikasi"
        targetBadge={deleting?.kode}
        targetName={deleting?.nama ?? ""}
        impactNotes={["Klasifikasi yang sudah dipakai template atau surat tidak dapat dihapus; nonaktifkan saja."]}
        isSubmitting={busy}
        onConfirm={async () => {
          if (!deleting) return;
          const ok = await mutate({ action: "delete_klasifikasi", id: deleting.id });
          if (ok) setDeleting(null);
        }}
      />
    </SectionCard>
  );
}
