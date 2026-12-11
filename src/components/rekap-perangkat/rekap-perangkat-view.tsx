"use client";

import React, { useState } from "react";
import { Download, FolderCheck, RefreshCw, Upload } from "lucide-react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import { useRekapPerangkat } from "@/lib/rekap-perangkat/use-rekap-perangkat";
import { formatPeriodLabel } from "@/lib/akademik/schedule";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { ErrorStateView, LoadingStateView } from "@/components/ui/data-states";
import { MasterAdminGuard } from "@/components/sarpras/master-admin-guard";
import { FormError } from "@/components/inventaris-ftk/shared";
import { RingkasanSection } from "@/components/rekap-perangkat/ringkasan-section";
import { ChecklistSection } from "@/components/rekap-perangkat/checklist-section";
import { DosenSection } from "@/components/rekap-perangkat/dosen-section";
import { PerangkatDrawer } from "@/components/rekap-perangkat/perangkat-drawer";
import { ImportRekapModal } from "@/components/rekap-perangkat/import-rekap-modal";

export type PerangkatSection = "ringkasan" | "checklist" | "dosen";

const SECTION_META: Record<PerangkatSection, { title: string; description: string }> = {
  ringkasan: {
    title: "Ringkasan Rekap Perangkat",
    description: "Progres pengumpulan RPS, RTM, Kontrak Kuliah, Soal UTS, dan Soal UAS per jenis dokumen dan per prodi.",
  },
  checklist: {
    title: "Checklist Dokumen",
    description: "Centang dokumen yang sudah diserahkan atau unggah berkasnya (PDF/DOC/DOCX, maks. 4 MB).",
  },
  dosen: {
    title: "Rekap per Dosen",
    description: "Kelengkapan tiap dosen beserta daftar kekurangan dan teks pengingat yang siap disalin.",
  },
};

export function RekapPerangkatView({ section }: { section: PerangkatSection }) {
  const { canAccessPage, defaultHomeHref } = useSarpras();
  const { data, loading, error, busy, reload, setPeriod, mutate, uploadFile, runImport } = useRekapPerangkat();
  const [importOpen, setImportOpen] = useState(false);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [syncError, setSyncError] = useState("");
  const meta = SECTION_META[section];

  if (!canAccessPage("rekap-perangkat")) {
    return <MasterAdminGuard sectionLabel="Rekap Perangkat" backHref={defaultHomeHref} />;
  }

  const period = data?.activePeriod ?? "";
  const selectedRow = data?.rows.find((r) => r.id === selectedRowId) ?? null;

  const sync = async () => {
    setSyncError("");
    const result = await mutate({ action: "sync_from_jadwal", period });
    if (!result.ok) setSyncError(result.error);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        icon={FolderCheck}
        title={meta.title}
        description={data ? `${formatPeriodLabel(period)} • ${meta.description}` : meta.description}
        actions={
          <>
            <Button type="button" variant="outline" size="sm" onClick={() => void sync()} disabled={!data || busy}>
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Sinkronkan dari Jadwal
            </Button>
            <a
              href={data ? `/api/rekap-perangkat/export?period=${encodeURIComponent(period)}` : undefined}
              aria-disabled={!data}
              className="inline-flex items-center gap-2 min-h-[44px] px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Ekspor Excel
            </a>
            <Button type="button" size="sm" onClick={() => setImportOpen(true)} disabled={!data || data.rows.length === 0}>
              <Upload className="w-4 h-4" aria-hidden="true" />
              Impor Excel
            </Button>
          </>
        }
      />

      {loading && !data ? <LoadingStateView message="Memuat Rekap Perangkat..." /> : null}
      {error && !data ? (
        <ErrorStateView title="Gagal Memuat Rekap Perangkat" description={error} onRetry={() => void reload()} />
      ) : null}

      {data ? (
        <>
          <section
            aria-label="Periode rekap"
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            <Select
              label="Periode"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              options={data.periods.map((p) => ({ value: p, label: formatPeriodLabel(p) }))}
            />
          </section>

          <FormError message={syncError} />

          {data.pendingSync > 0 ? (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200"
            >
              <p className="text-sm">
                <span className="font-semibold">{data.pendingSync} pasangan mata kuliah &amp; dosen</span> di Jadwal Kuliah
                periode ini belum masuk rekap.
              </p>
              <Button type="button" variant="secondary" size="sm" onClick={() => void sync()} disabled={busy}>
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                Sinkronkan Sekarang
              </Button>
            </div>
          ) : null}

          {data.rows.length === 0 && data.pendingSync === 0 ? (
            <p className="p-8 text-center text-sm text-slate-600 dark:text-slate-400 rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
              Jadwal Kuliah periode ini masih kosong. Impor jadwal di menu Akademik › Jadwal Kuliah, lalu kembali ke sini
              untuk menyinkronkan rekap.
            </p>
          ) : null}

          {data.rows.length > 0 ? (
            <>
              {section === "ringkasan" ? <RingkasanSection rows={data.rows} onOpenRow={setSelectedRowId} /> : null}
              {section === "checklist" ? (
                <ChecklistSection rows={data.rows} busy={busy} mutate={mutate} onOpenRow={setSelectedRowId} />
              ) : null}
              {section === "dosen" ? (
                <DosenSection rows={data.rows} periodLabel={formatPeriodLabel(period)} onOpenRow={setSelectedRowId} />
              ) : null}
            </>
          ) : null}
        </>
      ) : null}

      <PerangkatDrawer
        key={selectedRowId ?? "tertutup"}
        row={selectedRow}
        busy={busy}
        mutate={mutate}
        uploadFile={uploadFile}
        onClose={() => setSelectedRowId(null)}
      />
      <ImportRekapModal
        isOpen={importOpen}
        busy={busy}
        period={period}
        onClose={() => setImportOpen(false)}
        runImport={runImport}
      />
    </div>
  );
}
