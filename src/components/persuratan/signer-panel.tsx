"use client";

import React, { useEffect, useState } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { DataTable } from "@/components/ui/data-table";
import { SectionCard } from "@/components/persuratan/form-fields";
import type { OfficialIdLabel, PersuratanData, SuratSigner } from "@/types/persuratan";

const ID_LABELS: OfficialIdLabel[] = ["NUPTK", "NIDN", "NIP", "NIY"];

interface StaffAccountOption {
  id: string;
  username: string;
  full_name: string;
  is_active: boolean;
}

interface PanelProps {
  data: PersuratanData;
  busy: boolean;
  mutate: (body: Record<string, unknown>) => Promise<boolean>;
}

export function SignerPanel({ data, busy, mutate }: PanelProps) {
  const isMasterAdmin = data.viewer.isMasterAdmin;
  const [accounts, setAccounts] = useState<StaffAccountOption[]>([]);
  const [accountsError, setAccountsError] = useState("");
  const [editing, setEditing] = useState<SuratSigner | null>(null);
  const [idLabel, setIdLabel] = useState<OfficialIdLabel>("NUPTK");
  const [idNumber, setIdNumber] = useState("");
  const [linkedStaffId, setLinkedStaffId] = useState("");

  useEffect(() => {
    if (!isMasterAdmin) return;
    let active = true;
    fetch("/api/admin/accounts", { cache: "no-store" })
      .then(async (res) => {
        const body = (await res.json()) as { accounts?: StaffAccountOption[]; error?: string };
        if (!res.ok) throw new Error(body.error || "Daftar akun gagal dimuat.");
        if (active) setAccounts((body.accounts || []).filter((acc) => acc.is_active));
      })
      .catch((err: unknown) => {
        if (active) setAccountsError(err instanceof Error ? err.message : "Daftar akun gagal dimuat.");
      });
    return () => {
      active = false;
    };
  }, [isMasterAdmin]);

  const openForm = (row: SuratSigner) => {
    setEditing(row);
    setIdLabel(row.id_label ?? "NUPTK");
    setIdNumber(row.id_number ?? "");
    setLinkedStaffId(row.linked_staff_id ?? "");
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    const ok = await mutate({
      action: "update_signer",
      officialId: editing.official_id,
      data: { id_label: idLabel, id_number: idNumber, linked_staff_id: linkedStaffId || null },
    });
    if (ok) setEditing(null);
  };

  return (
    <SectionCard
      title="Pejabat Penandatangan"
      description="Daftar diambil dari Data Master > Pengurus Kampus. Hanya akun yang ditautkan ke pejabat yang dapat menyetujui dan menerbitkan surat atas nama pejabat itu."
    >
      {!isMasterAdmin ? (
        <p className="mb-4 text-xs text-slate-600 dark:text-slate-400">
          Hanya Master Admin yang dapat mengubah nomor identitas dan tautan akun pejabat.
        </p>
      ) : null}
      {accountsError ? (
        <p role="alert" className="mb-4 text-xs text-red-700 dark:text-red-400">
          {accountsError}
        </p>
      ) : null}
      <DataTable
        data={data.signers}
        rowKey={(row) => row.official_id}
        emptyTitle="Belum ada pejabat aktif"
        emptyDescription="Tambahkan pejabat (Dekan, Wakil Dekan, dll.) di Data Master > Pengurus Kampus."
        columns={[
          { key: "nama", header: "Nama", render: (row) => <span className="font-semibold">{row.full_name}</span> },
          { key: "jabatan", header: "Jabatan", render: (row) => row.position_title },
          {
            key: "identitas",
            header: "Identitas",
            render: (row) =>
              row.id_label && row.id_number ? (
                <span className="font-mono text-xs">{`${row.id_label}. ${row.id_number}`}</span>
              ) : (
                <span className="text-xs text-amber-800 dark:text-amber-300">Belum diisi</span>
              ),
          },
          {
            key: "akun",
            header: "Akun Penyetuju",
            render: (row) =>
              row.linked_staff_name ? (
                row.linked_staff_name
              ) : (
                <span className="text-xs text-amber-800 dark:text-amber-300">Belum ditautkan</span>
              ),
          },
          {
            key: "aksi",
            header: "Aksi",
            className: "text-right",
            render: (row) =>
              isMasterAdmin ? (
                <div className="flex justify-end">
                  <Button variant="ghost" size="sm" onClick={() => openForm(row)} aria-label={`Ubah penandatangan ${row.full_name}`}>
                    <Pencil className="w-4 h-4" aria-hidden="true" />
                  </Button>
                </div>
              ) : null,
          },
        ]}
      />

      <Modal
        isOpen={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Atur Penandatangan"
        description={editing ? `${editing.full_name} — ${editing.position_title}` : undefined}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Jenis Identitas"
              value={idLabel}
              onChange={(e) => setIdLabel(e.target.value as OfficialIdLabel)}
              options={ID_LABELS.map((label) => ({ value: label, label }))}
            />
            <div className="sm:col-span-2">
              <Input
                label="Nomor Identitas"
                value={idNumber}
                onChange={(e) => setIdNumber(e.target.value)}
                className="font-mono"
                maxLength={40}
                hint="Tampil di bawah nama pada blok tanda tangan."
              />
            </div>
          </div>
          <Select
            label="Akun Penyetuju"
            value={linkedStaffId}
            onChange={(e) => setLinkedStaffId(e.target.value)}
            searchable
            options={[
              { value: "", label: "(Tidak ditautkan)" },
              ...accounts.map((acc) => ({ value: acc.id, label: `${acc.full_name} (${acc.username})` })),
            ]}
          />
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Akun ini juga perlu izin halaman &quot;Persuratan: Persetujuan TTE&quot; di Akun Staf. Satu akun hanya dapat ditautkan ke satu pejabat.
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEditing(null)}>
              Batal
            </Button>
            <Button type="submit" disabled={busy}>
              Simpan
            </Button>
          </div>
        </form>
      </Modal>
    </SectionCard>
  );
}
