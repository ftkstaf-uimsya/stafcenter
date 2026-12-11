"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Download, Edit3, Eye, FileSpreadsheet, GraduationCap, Plus, Trash2, Upload } from "lucide-react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import { matchesFlexibleQuery } from "@/lib/search-normalize";
import { JENIS_TA_LABELS, PRODI_OPTIONS } from "@/lib/tugas-akhir/requirements";
import { hitungRekap } from "@/lib/tugas-akhir/status";
import { useTugasAkhir } from "@/lib/tugas-akhir/use-tugas-akhir";
import { StatCard } from "@/components/inventaris-ftk/shared";
import { MasterAdminGuard } from "@/components/sarpras/master-admin-guard";
import { ImportTaModal } from "@/components/tugas-akhir/import-ta-modal";
import { MahasiswaDrawer } from "@/components/tugas-akhir/mahasiswa-drawer";
import { MahasiswaFormModal } from "@/components/tugas-akhir/mahasiswa-form-modal";
import { DoneBadge, LINK_BUTTON_CLASS, STATUS_FIELDS } from "@/components/tugas-akhir/shared";
import { Button } from "@/components/ui/button";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { ErrorStateView, LoadingStateView } from "@/components/ui/data-states";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import type { TaMahasiswa } from "@/types/tugas-akhir";

type Dialog =
  | { type: "lihat" | "edit" | "hapus"; id: string }
  | { type: "tambah" | "impor" };

function RekapCard({ title, items }: { title: string; items: { label: string; value: number }[] }) {
  return (
    <section
      aria-label={`Rekap ${title}`}
      className="p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
    >
      <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{title}</h2>
      <dl className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
        {items.map(({ label, value }) => (
          <div key={label} className="py-2 flex items-center justify-between gap-3">
            <dt className="text-sm text-slate-700 dark:text-slate-300">{label}</dt>
            <dd className="font-mono text-lg font-bold text-slate-900 dark:text-slate-100">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button type="button" variant="ghost" size="sm" aria-label={label} title={label} onClick={onClick}>
      {children}
    </Button>
  );
}

export function RekapTugasAkhirView() {
  const { canAccessPage, defaultHomeHref } = useSarpras();
  const { data, loading, error, busy, reload, mutate, previewImport, commitImport } = useTugasAkhir();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [query, setQuery] = useState("");
  const [prodi, setProdi] = useState("");
  const [deleteError, setDeleteError] = useState("");

  const list = useMemo(() => data?.mahasiswa ?? [], [data]);
  const rekap = useMemo(() => hitungRekap(list), [list]);
  const filtered = useMemo(
    () =>
      list.filter(
        (m) => (!prodi || m.prodi === prodi) && matchesFlexibleQuery(`${m.nim} ${m.nama}`, query)
      ),
    [list, prodi, query]
  );
  const rowNumbers = useMemo(() => new Map(filtered.map((m, i) => [m.id, i + 1])), [filtered]);

  // Tautan dari Cari Cepat: /tugas-akhir?inspect=<id>
  useEffect(() => {
    const inspect = new URLSearchParams(window.location.search).get("inspect");
    if (inspect && list.some((m) => m.id === inspect)) setDialog({ type: "lihat", id: inspect });
  }, [list]);

  if (!canAccessPage("ta-rekap")) {
    return <MasterAdminGuard sectionLabel="Rekap Tugas Akhir" backHref={defaultHomeHref} />;
  }

  const closeDialog = () => {
    setDialog(null);
    setDeleteError("");
  };
  const selected = dialog && "id" in dialog ? list.find((m) => m.id === dialog.id) : undefined;

  const remove = async (id: string) => {
    const result = await mutate({ action: "delete_mahasiswa", id });
    if (result.ok) closeDialog();
    else setDeleteError(result.error);
  };

  const columns: DataTableColumn<TaMahasiswa>[] = [
    { key: "no", header: "No", render: (m) => rowNumbers.get(m.id) },
    { key: "nim", header: "NIM", render: (m) => <span className="font-mono text-xs">{m.nim}</span> },
    { key: "nama", header: "Nama", render: (m) => <span className="block min-w-[160px] font-medium">{m.nama}</span> },
    { key: "prodi", header: "Prodi", render: (m) => m.prodi ?? "-" },
    { key: "jenis", header: "Jenis TA", render: (m) => (m.jenis_ta ? JENIS_TA_LABELS[m.jenis_ta] : "-") },
    {
      key: "judul",
      header: "Judul",
      render: (m) => (
        <span className="w-56 line-clamp-2 text-xs" title={m.judul ?? undefined}>
          {m.judul ?? "-"}
        </span>
      ),
    },
    ...STATUS_FIELDS.map(
      ({ key, label }): DataTableColumn<TaMahasiswa> => ({
        key,
        header: label,
        render: (m) => <DoneBadge done={m[key]} />,
      })
    ),
    {
      key: "komentar",
      header: "Komentar",
      render: (m) => <span className="min-w-[120px] line-clamp-2 text-xs">{m.komentar ?? "-"}</span>,
    },
    {
      key: "aksi",
      header: "Aksi",
      render: (m) => (
        <div className="flex">
          <IconButton label={`Lihat ${m.nama}`} onClick={() => setDialog({ type: "lihat", id: m.id })}>
            <Eye className="w-4 h-4" aria-hidden="true" />
          </IconButton>
          <IconButton label={`Edit ${m.nama}`} onClick={() => setDialog({ type: "edit", id: m.id })}>
            <Edit3 className="w-4 h-4" aria-hidden="true" />
          </IconButton>
          <IconButton label={`Hapus ${m.nama}`} onClick={() => setDialog({ type: "hapus", id: m.id })}>
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </IconButton>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        icon={GraduationCap}
        title="Rekap Tugas Akhir"
        description="Perkembangan ujian seminar, ujian tugas akhir, dan validasi ijazah setiap mahasiswa."
        actions={
          <>
            <a href="/api/tugas-akhir/template" className={LINK_BUTTON_CLASS}>
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
              Unduh Template
            </a>
            <a href="/api/tugas-akhir/export" className={LINK_BUTTON_CLASS}>
              <Download className="w-4 h-4" aria-hidden="true" />
              Ekspor Excel
            </a>
            <Button type="button" variant="outline" size="sm" disabled={!data} onClick={() => setDialog({ type: "impor" })}>
              <Upload className="w-4 h-4" aria-hidden="true" />
              Impor Excel
            </Button>
            <Button type="button" size="sm" disabled={!data} onClick={() => setDialog({ type: "tambah" })}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              Tambah Data
            </Button>
          </>
        }
      />

      {loading && !data ? <LoadingStateView message="Memuat Rekap Tugas Akhir..." /> : null}
      {error ? (
        <ErrorStateView title="Gagal Memuat Rekap Tugas Akhir" description={error} onRetry={() => void reload()} />
      ) : null}

      {data ? (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <RekapCard
              title="Ujian Seminar"
              items={[
                { label: "Belum Ujian", value: rekap.seminar.belum },
                { label: "Revisi", value: rekap.seminar.revisi },
                { label: "Sudah Ujian", value: rekap.seminar.sudah },
              ]}
            />
            <RekapCard
              title="Ujian Tugas Akhir"
              items={[
                { label: "Belum Ujian TA", value: rekap.ta.belum },
                { label: "Revisi TA", value: rekap.ta.revisi },
                { label: "Sudah Ujian TA", value: rekap.ta.sudah },
              ]}
            />
            <RekapCard
              title="Validasi Ijazah"
              items={[
                { label: "Belum Validasi", value: rekap.validasi.belum },
                { label: "Sudah Validasi", value: rekap.validasi.sudah },
              ]}
            />
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Total Mahasiswa" value={rekap.total} />
            <StatCard label="Skripsi" value={rekap.skripsi} />
            <StatCard label="Artikel" value={rekap.artikel} />
            <StatCard label="Buku" value={rekap.buku} />
          </div>

          <section
            aria-label="Filter mahasiswa"
            className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            <Input
              label="Cari Mahasiswa"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="NIM atau nama"
            />
            <Select
              label="Program Studi"
              searchable={false}
              value={prodi}
              onChange={(e) => setProdi(e.target.value)}
              options={[{ value: "", label: "Semua Prodi" }, ...PRODI_OPTIONS]}
            />
          </section>

          <DataTable
            columns={columns}
            data={filtered}
            rowKey={(m) => m.id}
            emptyTitle={list.length === 0 ? "Belum ada data mahasiswa" : "Tidak ada mahasiswa yang cocok"}
            emptyDescription={
              list.length === 0
                ? "Tambah data satu per satu, atau unduh template lalu impor dari Excel."
                : "Ubah kata pencarian atau pilihan prodi."
            }
          />
        </>
      ) : null}

      {dialog?.type === "lihat" && selected ? (
        <MahasiswaDrawer
          mahasiswa={selected}
          onEdit={() => setDialog({ type: "edit", id: selected.id })}
          onClose={closeDialog}
        />
      ) : null}
      {dialog?.type === "tambah" || (dialog?.type === "edit" && selected) ? (
        <MahasiswaFormModal mahasiswa={selected ?? null} busy={busy} mutate={mutate} onClose={closeDialog} />
      ) : null}
      {dialog?.type === "impor" ? (
        <ImportTaModal busy={busy} previewImport={previewImport} commitImport={commitImport} onClose={closeDialog} />
      ) : null}
      {dialog?.type === "hapus" && selected ? (
        <ConfirmDeleteModal
          isOpen
          onClose={closeDialog}
          title="Hapus Data Mahasiswa"
          targetBadge={selected.nim}
          targetName={selected.nama}
          impactNotes={["Seluruh pendaftaran ujian dan berkas unggahan mahasiswa ini ikut dihapus permanen."]}
          errorMessage={deleteError}
          isSubmitting={busy}
          onConfirm={() => remove(selected.id)}
        />
      ) : null}
    </div>
  );
}
