"use client";

import React, { useState } from "react";
import { Download, Upload, Warehouse } from "lucide-react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import { useInventarisFtk } from "@/lib/inventaris-ftk/use-inventaris-ftk";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { ErrorStateView, LoadingStateView } from "@/components/ui/data-states";
import { MasterAdminGuard } from "@/components/sarpras/master-admin-guard";
import { ImportInventarisModal } from "@/components/inventaris-ftk/import-inventaris-modal";
import { RekapSection } from "@/components/inventaris-ftk/rekap-section";
import { RoomInventorySection } from "@/components/inventaris-ftk/room-inventory-section";
import { ConditionLogSection } from "@/components/inventaris-ftk/condition-log-section";
import { OfficeInventorySection } from "@/components/inventaris-ftk/office-inventory-section";

export type InventarisSection = "rekap" | "ruang-kelas" | "log-kondisi" | "kantor";

const SECTION_META: Record<InventarisSection, { title: string; description: string }> = {
  rekap: {
    title: "Rekapitulasi Inventaris FTK",
    description: "Ringkasan jumlah barang di ruang kelas & lab, kondisi barang kantor, dan log temuan kerusakan.",
  },
  "ruang-kelas": {
    title: "Inventaris Ruang Kelas",
    description: "Jumlah barang per ruang kelas/lab dan catatan kondisi singkat tiap ruang.",
  },
  "log-kondisi": {
    title: "Log Kondisi Kelas",
    description: "Catatan temuan kerusakan barang di ruang kelas beserta tindak lanjutnya.",
  },
  kantor: {
    title: "Inventaris Kantor FTK",
    description: "Perlengkapan dan peralatan kantor fakultas beserta kondisinya.",
  },
};

export function InventarisFtkView({ section }: { section: InventarisSection }) {
  const { canAccessPage, defaultHomeHref } = useSarpras();
  const { data, loading, error, busy, reload, mutate, runImport } = useInventarisFtk();
  const [importOpen, setImportOpen] = useState(false);
  const meta = SECTION_META[section];

  if (!canAccessPage("inventaris-ftk")) {
    return <MasterAdminGuard sectionLabel="Inventaris FTK" backHref={defaultHomeHref} />;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Warehouse}
        title={meta.title}
        description={meta.description}
        actions={
          <>
            <a
              href="/api/inventaris-ftk/export"
              className="inline-flex items-center gap-2 min-h-[44px] px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Ekspor Excel
            </a>
            <Button type="button" size="sm" onClick={() => setImportOpen(true)} disabled={!data}>
              <Upload className="w-4 h-4" aria-hidden="true" />
              Impor Excel
            </Button>
          </>
        }
      />

      {loading && !data ? <LoadingStateView message="Memuat Inventaris FTK..." /> : null}
      {error && !data ? (
        <ErrorStateView title="Gagal Memuat Inventaris FTK" description={error} onRetry={() => void reload()} />
      ) : null}

      {data ? (
        <>
          {section === "rekap" ? <RekapSection data={data} /> : null}
          {section === "ruang-kelas" ? <RoomInventorySection data={data} busy={busy} mutate={mutate} /> : null}
          {section === "log-kondisi" ? <ConditionLogSection data={data} busy={busy} mutate={mutate} /> : null}
          {section === "kantor" ? <OfficeInventorySection data={data} busy={busy} mutate={mutate} /> : null}
        </>
      ) : null}

      <ImportInventarisModal isOpen={importOpen} busy={busy} onClose={() => setImportOpen(false)} runImport={runImport} />
    </div>
  );
}
