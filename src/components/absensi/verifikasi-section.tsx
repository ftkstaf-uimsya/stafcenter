"use client";

import React, { useMemo, useState } from "react";
import { Check, Eye, X } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/inventaris-ftk/shared";
import { locationLabel } from "@/components/absensi/shared";
import { KIND_LABELS, formatLongDate, jakartaTime } from "@/lib/absensi/rekap";
import type { AbsensiMutation, MutationResult } from "@/lib/absensi/use-absensi";
import type { AbsensiAdminData, AbsensiCatatan } from "@/types/absensi";

interface VerifikasiSectionProps {
  data: AbsensiAdminData;
  busy: boolean;
  mutate: (mutation: AbsensiMutation) => Promise<MutationResult>;
  onOpenCatatan: (id: string) => void;
}

export function VerifikasiSection({ data, busy, mutate, onOpenCatatan }: VerifikasiSectionProps) {
  const [error, setError] = useState("");
  const namaPeserta = useMemo(() => new Map(data.peserta.map((p) => [p.id, p.full_name])), [data.peserta]);

  const decide = async (id: string, decision: "disahkan" | "ditolak") => {
    setError("");
    const result = await mutate({ action: "verify_catatan", id, decision });
    if (!result.ok) setError(result.error);
  };

  const columns: DataTableColumn<AbsensiCatatan>[] = [
    {
      key: "waktu",
      header: "Waktu",
      render: (c) => (
        <div>
          <p className="font-mono font-semibold">{jakartaTime(c.recorded_at)}</p>
          <p className="text-xs text-slate-600 dark:text-slate-400">{formatLongDate(c.attendance_date)}</p>
        </div>
      ),
    },
    {
      key: "nama",
      header: "Nama",
      render: (c) => (
        <div>
          <p className="font-semibold">{namaPeserta.get(c.peserta_id) ?? "Peserta terhapus"}</p>
          <p className="text-xs text-slate-600 dark:text-slate-400">Absen {KIND_LABELS[c.kind].toLowerCase()}</p>
        </div>
      ),
    },
    {
      key: "lokasi",
      header: "Lokasi",
      render: (c) => (
        <div className="text-xs">
          <p className="font-semibold">{locationLabel(c)}</p>
          <p className="text-slate-600 dark:text-slate-400">Akurasi ±{Math.round(c.accuracy_m)} m</p>
        </div>
      ),
    },
    {
      key: "keterangan",
      header: "Keterangan",
      render: (c) => <p className="text-xs max-w-xs whitespace-pre-wrap break-words">{c.keterangan || "-"}</p>,
    },
    {
      key: "aksi",
      header: "Aksi",
      render: (c) => (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => onOpenCatatan(c.id)}>
            <Eye className="w-4 h-4" aria-hidden="true" />
            Detail
          </Button>
          <Button type="button" size="sm" onClick={() => void decide(c.id, "disahkan")} disabled={busy}>
            <Check className="w-4 h-4" aria-hidden="true" />
            Sahkan
          </Button>
          <Button type="button" size="sm" variant="danger" onClick={() => void decide(c.id, "ditolak")} disabled={busy}>
            <X className="w-4 h-4" aria-hidden="true" />
            Tolak
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <FormError message={error} />
      <DataTable
        columns={columns}
        data={data.menunggu}
        rowKey={(c) => c.id}
        emptyTitle="Tidak ada yang menunggu"
        emptyDescription="Semua absen di luar zona sudah diputuskan."
      />
    </div>
  );
}
