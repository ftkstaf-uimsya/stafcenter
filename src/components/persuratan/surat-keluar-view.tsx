"use client";

import React, { useMemo, useState } from "react";
import { Archive, CopyPlus, FileSpreadsheet, Pencil, Plus, Printer, Send, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { DataTable } from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { PersuratanGate } from "@/components/persuratan/persuratan-gate";
import { SuratStatusBadge } from "@/components/persuratan/surat-status-badge";
import { SuratFormModal } from "@/components/persuratan/surat-form-modal";
import { SuratBatchModal } from "@/components/persuratan/surat-batch-modal";
import { SuratDetailDrawer } from "@/components/persuratan/surat-detail-drawer";
import { SuratPrintModal } from "@/components/persuratan/surat-print-modal";
import { formatTanggalIndonesia } from "@/lib/persuratan/numbering";
import { canTransition } from "@/lib/persuratan/status";
import { usePersuratan } from "@/lib/persuratan/use-persuratan";
import { matchesFlexibleQuery } from "@/lib/search-normalize";
import type { PersuratanData, SuratDokumen, SuratStatus } from "@/types/persuratan";

type FilterId = "semua" | "draft" | "menunggu_ttd" | "terbit" | "dicabut" | "arsip";

const FILTER_STATUSES: Record<FilterId, SuratStatus[] | null> = {
  semua: null,
  draft: ["draft", "revisi"],
  menunggu_ttd: ["menunggu_ttd"],
  terbit: ["terbit"],
  dicabut: ["dicabut"],
  arsip: ["arsip"],
};

export function SuratKeluarView() {
  const persuratan = usePersuratan();
  return (
    <div className="space-y-5">
      {!persuratan.data ? (
        <PageHeader icon={Send} title="Surat Keluar" description="Susun, ajukan, dan cetak surat keluar fakultas." />
      ) : null}
      <PersuratanGate
        data={persuratan.data}
        loading={persuratan.loading}
        error={persuratan.error}
        onRetry={() => void persuratan.reload()}
      >
        {(data) => <SuratKeluarContent {...persuratan} data={data} />}
      </PersuratanGate>
    </div>
  );
}

type ContentProps = { data: PersuratanData } & Omit<ReturnType<typeof usePersuratan>, "data">;

function SuratKeluarContent({ data, busy, mutate, uploadFile, parseExcel }: ContentProps) {
  const [filter, setFilter] = useState<FilterId>("semua");
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SuratDokumen | null>(null);
  const [batchOpen, setBatchOpen] = useState(false);
  const [printLetters, setPrintLetters] = useState<SuratDokumen[]>([]);
  const [deleting, setDeleting] = useState<SuratDokumen | null>(null);

  const signerNameById = useMemo(
    () => new Map(data.signers.map((s) => [s.official_id, s.full_name])),
    [data.signers]
  );

  const visible = useMemo(() => {
    const statuses = FILTER_STATUSES[filter];
    return data.dokumen.filter((surat) => {
      if (statuses && !statuses.includes(surat.status)) return false;
      if (!query.trim()) return true;
      return matchesFlexibleQuery(`${surat.nomor_surat} ${surat.perihal} ${surat.tujuan}`, query);
    });
  }, [data.dokumen, filter, query]);

  const countFor = (id: FilterId) => {
    const statuses = FILTER_STATUSES[id];
    return statuses ? data.dokumen.filter((s) => statuses.includes(s.status)).length : data.dokumen.length;
  };

  const activeSurat = data.dokumen.find((s) => s.id === activeId) ?? null;
  const selected = data.dokumen.filter((s) => selectedIds.includes(s.id));
  const submittable = selected.filter((s) => canTransition(s.status, "submit"));

  const openForm = (surat: SuratDokumen | null) => {
    setEditing(surat);
    setFormOpen(true);
  };

  const runAndClose = async (body: Record<string, unknown>) => {
    const ok = await mutate(body);
    if (ok) setActiveId(null);
  };

  const drawerFooter = (surat: SuratDokumen) => (
    <div className="flex flex-wrap justify-end gap-2">
      {surat.source_mode === "in_app" ? (
        <Button variant="outline" onClick={() => setPrintLetters([surat])}>
          <Printer className="w-4 h-4" aria-hidden="true" />
          Pratinjau
        </Button>
      ) : null}
      {canTransition(surat.status, "update") ? (
        <Button variant="outline" onClick={() => openForm(surat)}>
          <Pencil className="w-4 h-4" aria-hidden="true" />
          Ubah
        </Button>
      ) : null}
      {canTransition(surat.status, "delete") ? (
        <Button variant="danger" onClick={() => setDeleting(surat)}>
          <Trash2 className="w-4 h-4" aria-hidden="true" />
          Hapus
        </Button>
      ) : null}
      {canTransition(surat.status, "archive") ? (
        <Button variant="outline" disabled={busy} onClick={() => void runAndClose({ action: "archive_surat", id: surat.id })}>
          <Archive className="w-4 h-4" aria-hidden="true" />
          Arsipkan
        </Button>
      ) : null}
      {canTransition(surat.status, "create_revision") ? (
        <Button variant="outline" disabled={busy} onClick={() => void runAndClose({ action: "create_revision", id: surat.id })}>
          <CopyPlus className="w-4 h-4" aria-hidden="true" />
          Buat Revisi
        </Button>
      ) : null}
      {canTransition(surat.status, "submit") ? (
        <Button disabled={busy} onClick={() => void runAndClose({ action: "submit_surat", ids: [surat.id] })}>
          <Send className="w-4 h-4" aria-hidden="true" />
          Ajukan TTE
        </Button>
      ) : null}
    </div>
  );

  return (
    <>
      <PageHeader
        icon={Send}
        title="Surat Keluar"
        description="Susun surat dari template atau PDF, ajukan ke pejabat untuk TTE, lalu cetak setelah terbit."
        actions={
          <>
            <Button variant="outline" onClick={() => setBatchOpen(true)} disabled={data.templates.length === 0}>
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
              Surat Massal Excel
            </Button>
            <Button onClick={() => openForm(null)} disabled={data.klasifikasi.length === 0 || data.signers.length === 0}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              Buat Surat
            </Button>
          </>
        }
      />
      {data.klasifikasi.length === 0 || data.signers.length === 0 ? (
        <p className="px-4 py-3 rounded-xl border border-amber-300 bg-amber-50 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          Isi klasifikasi surat di Template &amp; Penomoran dan pejabat di Data Master &gt; Pengurus Kampus sebelum membuat surat.
        </p>
      ) : null}

      <SegmentedTabs<FilterId>
        ariaLabel="Saring status surat"
        activeId={filter}
        onChange={(id) => {
          setFilter(id);
          setSelectedIds([]);
        }}
        tabs={[
          { id: "semua", label: "Semua", count: countFor("semua") },
          { id: "draft", label: "Draft & Revisi", count: countFor("draft") },
          { id: "menunggu_ttd", label: "Menunggu TTE", count: countFor("menunggu_ttd") },
          { id: "terbit", label: "Terbit", count: countFor("terbit") },
          { id: "dicabut", label: "Dicabut", count: countFor("dicabut") },
          { id: "arsip", label: "Arsip", count: countFor("arsip") },
        ]}
      />

      <section
        aria-label="Pencarian dan aksi massal surat"
        className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
      >
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari nomor, perihal, atau tujuan..."
          aria-label="Cari surat keluar"
          className="min-h-[44px] w-full sm:w-80 px-3 py-2 text-xs rounded-lg border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
        />
        {selected.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-700 dark:text-slate-300">{selected.length} dipilih</span>
            <Button variant="outline" size="sm" onClick={() => setPrintLetters(selected)}>
              <Printer className="w-4 h-4" aria-hidden="true" />
              Pratinjau
            </Button>
            <Button
              size="sm"
              disabled={busy || submittable.length === 0}
              onClick={async () => {
                const ok = await mutate({ action: "submit_surat", ids: submittable.map((s) => s.id) });
                if (ok) setSelectedIds([]);
              }}
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              Ajukan {submittable.length} TTE
            </Button>
          </div>
        ) : null}
      </section>

      <DataTable
        data={visible}
        rowKey={(row) => row.id}
        emptyTitle="Belum ada surat"
        emptyDescription="Buat surat baru atau surat massal dari Excel."
        onRowClick={(row) => setActiveId(row.id)}
        activeRowKey={activeId}
        selectable
        selectedRowKeys={selectedIds}
        onToggleRowKey={(key) =>
          setSelectedIds((prev) => (prev.includes(key) ? prev.filter((id) => id !== key) : [...prev, key]))
        }
        onToggleAllVisible={(keys, next) =>
          setSelectedIds((prev) => (next ? Array.from(new Set([...prev, ...keys])) : prev.filter((id) => !keys.includes(id))))
        }
        columns={[
          {
            key: "nomor",
            header: "Nomor",
            render: (row) =>
              row.nomor_surat ? (
                <span className="font-mono text-xs">{row.nomor_surat}</span>
              ) : (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {row.nomor_induk ? `Induk ${row.nomor_induk}.${row.nomor_sub}` : "Belum bernomor"}
                </span>
              ),
          },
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
          { key: "tanggal", header: "Tanggal", render: (row) => <span className="whitespace-nowrap text-xs">{formatTanggalIndonesia(row.tanggal_surat)}</span> },
          {
            key: "penandatangan",
            header: "Penandatangan",
            render: (row) => <span className="text-xs">{row.signer_name || signerNameById.get(row.signer_official_id ?? "") || "-"}</span>,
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
      <SuratFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        data={data}
        editing={editing}
        busy={busy}
        mutate={mutate}
        uploadFile={uploadFile}
      />
      <SuratBatchModal isOpen={batchOpen} onClose={() => setBatchOpen(false)} data={data} busy={busy} mutate={mutate} parseExcel={parseExcel} />
      <SuratPrintModal isOpen={printLetters.length > 0} onClose={() => setPrintLetters([])} letters={printLetters} data={data} />
      <ConfirmDeleteModal
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Hapus Draft Surat"
        targetBadge={deleting?.nomor_induk ? `${deleting.nomor_induk}.${deleting.nomor_sub}` : undefined}
        targetName={deleting?.perihal ?? ""}
        impactNotes={["Hanya draft yang belum disetujui yang dapat dihapus. Nomor induk batch tidak dipakai ulang."]}
        isSubmitting={busy}
        onConfirm={async () => {
          if (!deleting) return;
          const ok = await mutate({ action: "delete_surat", id: deleting.id });
          if (ok) {
            setDeleting(null);
            setActiveId(null);
          }
        }}
      />
    </>
  );
}
