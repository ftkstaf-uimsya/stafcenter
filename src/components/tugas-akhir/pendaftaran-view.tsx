"use client";

import React, { useMemo, useState } from "react";
import { Inbox, Link2 } from "lucide-react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import { formatTimestampWib } from "@/lib/persuratan/numbering";
import {
  JENIS_UJIAN,
  JENIS_UJIAN_LIST,
  STATUS_PENDAFTARAN_LABELS,
  SYARAT_BERKAS,
} from "@/lib/tugas-akhir/requirements";
import { useTugasAkhir, type MutationResult, type TaMutation } from "@/lib/tugas-akhir/use-tugas-akhir";
import { MAX_KOMENTAR } from "@/lib/tugas-akhir/validate";
import { FormError, TextArea } from "@/components/inventaris-ftk/shared";
import { MasterAdminGuard } from "@/components/sarpras/master-admin-guard";
import { DetailList, StatusPendaftaranBadge } from "@/components/tugas-akhir/shared";
import { Button } from "@/components/ui/button";
import { ErrorStateView, LoadingStateView } from "@/components/ui/data-states";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Drawer } from "@/components/ui/drawer";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { Select } from "@/components/ui/select";
import type { StatusPendaftaran, TaPendaftaran } from "@/types/tugas-akhir";

const STATUS_TABS: readonly StatusPendaftaran[] = ["menunggu", "lengkap", "perbaikan"];

function BerkasGrid({ pendaftaran }: { pendaftaran: TaPendaftaran }) {
  return (
    <ul role="list" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {SYARAT_BERKAS.map(({ key, label }) => {
        const file = pendaftaran.berkas[key];
        const href = `/api/tugas-akhir/file/${pendaftaran.id}?key=${key}`;
        return (
          <li key={key} className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
            {file ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Buka ${label}`}
                className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- signed URL privat, tidak lewat optimasi gambar */}
                <img
                  src={href}
                  alt={label}
                  loading="lazy"
                  className="w-full h-36 object-cover object-top bg-slate-100 dark:bg-slate-800"
                />
              </a>
            ) : (
              <p className="h-36 flex items-center justify-center text-xs text-slate-600 dark:text-slate-400">
                Tidak ada berkas
              </p>
            )}
            <p className="p-2.5 text-xs font-medium text-slate-900 dark:text-slate-100">{label}</p>
          </li>
        );
      })}
    </ul>
  );
}

function PendaftaranDrawer({
  pendaftaran,
  busy,
  mutate,
  onClose,
}: {
  pendaftaran: TaPendaftaran;
  busy: boolean;
  mutate: (mutation: TaMutation) => Promise<MutationResult>;
  onClose: () => void;
}) {
  const [catatan, setCatatan] = useState(pendaftaran.catatan ?? "");
  const [error, setError] = useState("");
  const { mahasiswa } = pendaftaran;

  const setStatus = async (status: "lengkap" | "perbaikan") => {
    setError("");
    const result = await mutate({ action: "set_status_pendaftaran", id: pendaftaran.id, status, catatan });
    if (result.ok) onClose();
    else setError(result.error);
  };

  return (
    <Drawer
      isOpen
      onClose={onClose}
      title={mahasiswa.nama}
      subtitle={`${JENIS_UJIAN[pendaftaran.jenis_ujian].label} • ${formatTimestampWib(pendaftaran.created_at)}`}
      headerBadge={<StatusPendaftaranBadge status={pendaftaran.status} />}
      widthClass="max-w-2xl"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void setStatus("perbaikan")}>
            Perlu Perbaikan
          </Button>
          <Button type="button" size="sm" disabled={busy} onClick={() => void setStatus("lengkap")}>
            Tandai Lengkap
          </Button>
        </div>
      }
    >
      <DetailList
        items={[
          { label: "NIM", value: mahasiswa.nim, mono: true },
          { label: "NIS", value: mahasiswa.nis, mono: true },
          { label: "Tahun Masuk", value: mahasiswa.tahun_masuk },
          { label: "Prodi", value: mahasiswa.prodi },
          {
            label: "Diperiksa",
            value: pendaftaran.diperiksa_at
              ? `${formatTimestampWib(pendaftaran.diperiksa_at)} oleh ${pendaftaran.diperiksa_oleh ?? "-"}`
              : "Belum",
          },
        ]}
      />
      <BerkasGrid pendaftaran={pendaftaran} />
      <TextArea
        id={`ta-catatan-${pendaftaran.id}`}
        label="Catatan untuk mahasiswa (wajib bila perlu perbaikan)"
        value={catatan}
        onChange={setCatatan}
        maxLength={MAX_KOMENTAR}
      />
      <FormError message={error} />
    </Drawer>
  );
}

const columns: DataTableColumn<TaPendaftaran>[] = [
  { key: "waktu", header: "Waktu Daftar", render: (p) => formatTimestampWib(p.created_at) },
  { key: "nim", header: "NIM", render: (p) => <span className="font-mono text-xs">{p.mahasiswa.nim}</span> },
  { key: "nama", header: "Nama", render: (p) => <span className="font-medium">{p.mahasiswa.nama}</span> },
  { key: "prodi", header: "Prodi", render: (p) => p.mahasiswa.prodi ?? "-" },
  { key: "jenis", header: "Jenis Ujian", render: (p) => JENIS_UJIAN[p.jenis_ujian].label },
  { key: "status", header: "Status", render: (p) => <StatusPendaftaranBadge status={p.status} /> },
  { key: "catatan", header: "Catatan", render: (p) => <span className="line-clamp-2 text-xs">{p.catatan ?? "-"}</span> },
];

export function PendaftaranTugasAkhirView() {
  const { canAccessPage, defaultHomeHref, notify } = useSarpras();
  const { data, loading, error, busy, reload, mutate } = useTugasAkhir();
  const [status, setStatus] = useState<StatusPendaftaran>("menunggu");
  const [jenis, setJenis] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const byJenis = useMemo(
    () => (data?.pendaftaran ?? []).filter((p) => !jenis || p.jenis_ujian === jenis),
    [data, jenis]
  );
  const selected = byJenis.find((p) => p.id === selectedId);

  if (!canAccessPage("ta-pendaftaran")) {
    return <MasterAdminGuard sectionLabel="Pendaftaran Tugas Akhir" backHref={defaultHomeHref} />;
  }

  const copyLink = async () => {
    const link = `${window.location.origin}/daftar-ta`;
    try {
      await navigator.clipboard.writeText(link);
      notify("success", "Tautan Disalin", link);
    } catch {
      notify("info", "Salin Tautan Ini", link);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Inbox}
        title="Pendaftaran Seminar & Ujian"
        description="Periksa kelengkapan berkas yang dikirim mahasiswa lewat formulir publik."
        actions={
          <Button type="button" variant="outline" size="sm" onClick={() => void copyLink()}>
            <Link2 className="w-4 h-4" aria-hidden="true" />
            Salin Tautan Formulir
          </Button>
        }
      />

      {loading && !data ? <LoadingStateView message="Memuat pendaftaran..." /> : null}
      {error ? (
        <ErrorStateView title="Gagal Memuat Pendaftaran" description={error} onRetry={() => void reload()} />
      ) : null}

      {data ? (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <SegmentedTabs
              ariaLabel="Status pendaftaran"
              activeId={status}
              onChange={setStatus}
              tabs={STATUS_TABS.map((id) => ({
                id,
                label: STATUS_PENDAFTARAN_LABELS[id],
                count: byJenis.filter((p) => p.status === id).length,
              }))}
            />
            <div className="w-full sm:w-64">
              <Select
                label="Jenis Ujian"
                searchable={false}
                value={jenis}
                onChange={(e) => setJenis(e.target.value)}
                options={[
                  { value: "", label: "Semua Jenis" },
                  ...JENIS_UJIAN_LIST.map((id) => ({ value: id, label: JENIS_UJIAN[id].label })),
                ]}
              />
            </div>
          </div>
          <DataTable
            columns={columns}
            data={byJenis.filter((p) => p.status === status)}
            rowKey={(p) => p.id}
            onRowClick={(p) => setSelectedId(p.id)}
            emptyTitle="Tidak ada pendaftaran"
            emptyDescription={`Belum ada pendaftaran berstatus ${STATUS_PENDAFTARAN_LABELS[status]}.`}
          />
        </>
      ) : null}

      {selected ? (
        <PendaftaranDrawer
          key={selected.id}
          pendaftaran={selected}
          busy={busy}
          mutate={mutate}
          onClose={() => setSelectedId(null)}
        />
      ) : null}
    </div>
  );
}
