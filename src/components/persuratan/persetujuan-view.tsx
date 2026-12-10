"use client";

import React, { useMemo, useState } from "react";
import { BadgeCheck, Printer, Signature, Undo2, XCircle } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { DataTable } from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { PersuratanGate } from "@/components/persuratan/persuratan-gate";
import { SuratStatusBadge } from "@/components/persuratan/surat-status-badge";
import { SuratDetailDrawer } from "@/components/persuratan/surat-detail-drawer";
import { SuratPrintModal } from "@/components/persuratan/surat-print-modal";
import { FormError, TextareaField } from "@/components/persuratan/form-fields";
import { formatTanggalIndonesia, formatTimestampWib } from "@/lib/persuratan/numbering";
import { canTransition } from "@/lib/persuratan/status";
import { usePersuratan } from "@/lib/persuratan/use-persuratan";
import type { PersuratanData, SuratDokumen } from "@/types/persuratan";

type TabId = "antrian" | "riwayat";
type ReasonDialog = { kind: "return" | "revoke"; surat: SuratDokumen } | null;

export function PersetujuanView() {
  const persuratan = usePersuratan();
  return (
    <div className="space-y-5">
      <PageHeader
        icon={Signature}
        title="Persetujuan TTE"
        description="Periksa surat yang diajukan kepada Anda, lalu setujui untuk menerbitkan nomor dan QR tanda tangan elektronik."
      />
      <PersuratanGate
        data={persuratan.data}
        loading={persuratan.loading}
        error={persuratan.error}
        onRetry={() => void persuratan.reload()}
      >
        {(data) =>
          data.viewer.officialId ? (
            <PersetujuanContent data={data} busy={persuratan.busy} mutate={persuratan.mutate} />
          ) : (
            <p className="px-4 py-3 rounded-xl border border-amber-300 bg-amber-50 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              Akun Anda belum ditautkan ke data pejabat penandatangan. Minta Master Admin menautkannya di Template &amp;
              Penomoran &gt; Penandatangan.
            </p>
          )
        }
      </PersuratanGate>
    </div>
  );
}

interface ContentProps {
  data: PersuratanData;
  busy: boolean;
  mutate: (body: Record<string, unknown>) => Promise<boolean>;
}

function PersetujuanContent({ data, busy, mutate }: ContentProps) {
  const officialId = data.viewer.officialId;
  const [tab, setTab] = useState<TabId>("antrian");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [approving, setApproving] = useState<SuratDokumen[]>([]);
  const [reasonDialog, setReasonDialog] = useState<ReasonDialog>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [printLetters, setPrintLetters] = useState<SuratDokumen[]>([]);

  const mine = useMemo(
    () => data.dokumen.filter((s) => s.signer_official_id === officialId),
    [data.dokumen, officialId]
  );
  const queue = mine.filter((s) => s.status === "menunggu_ttd");
  const history = mine.filter((s) => s.status === "terbit" || s.status === "dicabut" || s.status === "arsip");
  const rows = tab === "antrian" ? queue : history;
  const activeSurat = data.dokumen.find((s) => s.id === activeId) ?? null;
  const selectedQueue = queue.filter((s) => selectedIds.includes(s.id));

  const openReason = (kind: "return" | "revoke", surat: SuratDokumen) => {
    setReason("");
    setReasonError("");
    setReasonDialog({ kind, surat });
  };

  const submitReason = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reasonDialog) return;
    if (!reason.trim()) {
      setReasonError(reasonDialog.kind === "return" ? "Tuliskan bagian yang perlu diperbaiki." : "Tuliskan alasan pencabutan.");
      return;
    }
    const ok = await mutate(
      reasonDialog.kind === "return"
        ? { action: "return_surat", id: reasonDialog.surat.id, catatan: reason }
        : { action: "revoke_surat", id: reasonDialog.surat.id, reason }
    );
    if (ok) {
      setReasonDialog(null);
      setActiveId(null);
    }
  };

  const confirmApprove = async () => {
    const ok = await mutate({ action: "approve_surat", ids: approving.map((s) => s.id) });
    if (ok) {
      setApproving([]);
      setSelectedIds([]);
      setActiveId(null);
    }
  };

  const drawerFooter = (surat: SuratDokumen) => (
    <div className="flex flex-wrap justify-end gap-2">
      {surat.source_mode === "in_app" ? (
        <Button variant="outline" onClick={() => setPrintLetters([surat])}>
          <Printer className="w-4 h-4" aria-hidden="true" />
          Pratinjau
        </Button>
      ) : null}
      {canTransition(surat.status, "revoke") ? (
        <Button variant="danger" onClick={() => openReason("revoke", surat)}>
          <XCircle className="w-4 h-4" aria-hidden="true" />
          Cabut Surat
        </Button>
      ) : null}
      {canTransition(surat.status, "return") ? (
        <Button variant="outline" onClick={() => openReason("return", surat)}>
          <Undo2 className="w-4 h-4" aria-hidden="true" />
          Kembalikan
        </Button>
      ) : null}
      {canTransition(surat.status, "approve") ? (
        <Button onClick={() => setApproving([surat])}>
          <BadgeCheck className="w-4 h-4" aria-hidden="true" />
          Setujui &amp; Terbitkan
        </Button>
      ) : null}
    </div>
  );

  return (
    <>
      <SegmentedTabs<TabId>
        ariaLabel="Antrian persetujuan"
        activeId={tab}
        onChange={(id) => {
          setTab(id);
          setSelectedIds([]);
        }}
        tabs={[
          { id: "antrian", label: "Menunggu Persetujuan", count: queue.length },
          { id: "riwayat", label: "Sudah Diterbitkan", count: history.length },
        ]}
      />

      {tab === "antrian" && selectedQueue.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <span className="text-xs text-slate-700 dark:text-slate-300">{selectedQueue.length} surat dipilih</span>
          <Button size="sm" disabled={busy} onClick={() => setApproving(selectedQueue)}>
            <BadgeCheck className="w-4 h-4" aria-hidden="true" />
            Setujui {selectedQueue.length} Surat
          </Button>
        </div>
      ) : null}

      <DataTable
        data={rows}
        rowKey={(row) => row.id}
        emptyTitle={tab === "antrian" ? "Tidak ada surat menunggu" : "Belum ada surat terbit"}
        emptyDescription={
          tab === "antrian"
            ? "Surat yang diajukan staf untuk Anda tandatangani akan muncul di sini."
            : "Surat yang sudah Anda setujui akan tercatat di sini."
        }
        onRowClick={(row) => setActiveId(row.id)}
        activeRowKey={activeId}
        selectable={tab === "antrian"}
        selectedRowKeys={selectedIds}
        onToggleRowKey={(key) =>
          setSelectedIds((prev) => (prev.includes(key) ? prev.filter((id) => id !== key) : [...prev, key]))
        }
        onToggleAllVisible={(keys, next) =>
          setSelectedIds((prev) => (next ? Array.from(new Set([...prev, ...keys])) : prev.filter((id) => !keys.includes(id))))
        }
        columns={[
          {
            key: "perihal",
            header: "Perihal",
            render: (row) => (
              <div className="min-w-[12rem]">
                <p className="font-semibold text-slate-900 dark:text-slate-100">{row.perihal}</p>
                <p className="text-xs text-slate-600 dark:text-slate-400">{row.tujuan || "-"}</p>
              </div>
            ),
          },
          {
            key: "nomor",
            header: "Nomor",
            render: (row) => (
              <span className="font-mono text-xs">
                {row.nomor_surat || (row.nomor_induk ? `Induk ${row.nomor_induk}.${row.nomor_sub}` : "Saat disetujui")}
              </span>
            ),
          },
          { key: "tanggal", header: "Tanggal Surat", render: (row) => <span className="whitespace-nowrap text-xs">{formatTanggalIndonesia(row.tanggal_surat)}</span> },
          {
            key: "waktu",
            header: tab === "antrian" ? "Diajukan" : "Disetujui",
            render: (row) => (
              <span className="whitespace-nowrap text-xs">{formatTimestampWib(tab === "antrian" ? row.updated_at : row.signed_at)}</span>
            ),
          },
          { key: "status", header: "Status", render: (row) => <SuratStatusBadge status={row.status} /> },
        ]}
      />

      <SuratDetailDrawer
        surat={activeSurat}
        data={data}
        onClose={() => setActiveId(null)}
        footer={activeSurat ? drawerFooter(activeSurat) : undefined}
      />
      <SuratPrintModal isOpen={printLetters.length > 0} onClose={() => setPrintLetters([])} letters={printLetters} data={data} />

      <Modal
        isOpen={approving.length > 0}
        onClose={() => setApproving([])}
        title={approving.length > 1 ? `Setujui ${approving.length} Surat?` : "Setujui Surat?"}
        description="Nomor surat dan QR tanda tangan elektronik atas nama Anda akan diterbitkan. Isi surat terkunci setelah terbit."
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">
          <ul className="max-h-48 overflow-auto text-sm space-y-1 text-slate-900 dark:text-slate-100">
            {approving.map((s) => (
              <li key={s.id} className="truncate">
                {s.perihal}
              </li>
            ))}
          </ul>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setApproving([])}>
              Batal
            </Button>
            <Button disabled={busy} onClick={() => void confirmApprove()}>
              <BadgeCheck className="w-4 h-4" aria-hidden="true" />
              {busy ? "Memproses..." : "Ya, Setujui & Terbitkan"}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(reasonDialog)}
        onClose={() => setReasonDialog(null)}
        title={reasonDialog?.kind === "return" ? "Kembalikan untuk Revisi" : "Cabut Surat"}
        description={
          reasonDialog?.kind === "return"
            ? "Surat kembali ke penyusun bersama catatan Anda."
            : "Surat tetap tercatat, tetapi halaman verifikasi QR akan menampilkan status DICABUT beserta alasannya."
        }
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={submitReason} className="space-y-4">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{reasonDialog?.surat.perihal}</p>
          <TextareaField
            label={reasonDialog?.kind === "return" ? "Catatan Revisi *" : "Alasan Pencabutan *"}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={4}
            maxLength={reasonDialog?.kind === "return" ? 2000 : 500}
          />
          <FormError message={reasonError} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setReasonDialog(null)}>
              Batal
            </Button>
            <Button type="submit" variant={reasonDialog?.kind === "revoke" ? "danger" : "primary"} disabled={busy}>
              {reasonDialog?.kind === "return" ? "Kembalikan" : "Cabut Surat"}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
