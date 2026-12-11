"use client";

import React, { useMemo, useState } from "react";
import { Download, RefreshCw, UserCheck } from "lucide-react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import { useAbsensi } from "@/lib/absensi/use-absensi";
import { MONTH_PATTERN, jakartaDate, monthRange } from "@/lib/absensi/rekap";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorStateView, LoadingStateView } from "@/components/ui/data-states";
import { MasterAdminGuard } from "@/components/sarpras/master-admin-guard";
import { LINK_BUTTON_CLASS } from "@/components/tugas-akhir/shared";
import { RingkasanSection } from "@/components/absensi/ringkasan-section";
import { HarianSection } from "@/components/absensi/harian-section";
import { VerifikasiSection } from "@/components/absensi/verifikasi-section";
import { RekapSection } from "@/components/absensi/rekap-section";
import { PesertaSection } from "@/components/absensi/peserta-section";
import { PengaturanSection } from "@/components/absensi/pengaturan-section";
import { CatatanDrawer } from "@/components/absensi/catatan-drawer";

export type AbsensiSection = "ringkasan" | "harian" | "verifikasi" | "rekap" | "peserta" | "pengaturan";

const SECTION_META: Record<AbsensiSection, { title: string; description: string }> = {
  ringkasan: { title: "Ringkasan Absensi", description: "Kehadiran dosen dan staf FTK hari ini." },
  harian: { title: "Log Harian Absensi", description: "Semua absen datang dan pulang pada tanggal yang dipilih." },
  verifikasi: {
    title: "Verifikasi Luar Zona",
    description: "Absen di luar zona kampus menunggu keputusan admin sebelum dihitung hadir.",
  },
  rekap: {
    title: "Rekap Bulanan Absensi",
    description: "Staf memakai aturan jam datang/pulang; dosen berjam fleksibel sehingga dihitung hari hadirnya.",
  },
  peserta: {
    title: "Peserta & Link Absen",
    description: "Setiap dosen dan staf punya link absen pribadi. Ganti link bila link lama tersebar.",
  },
  pengaturan: { title: "Zona & Aturan Absensi", description: "Zona lokasi kampus, jam staf, hari libur, dan masa simpan foto." },
};

const currentMonth = () => jakartaDate(new Date()).slice(0, 7);

export function AbsensiView({ section }: { section: AbsensiSection }) {
  const { canAccessPage, defaultHomeHref, authUser } = useSarpras();
  const [date, setDate] = useState(() => jakartaDate(new Date()));
  const [month, setMonth] = useState(currentMonth);
  const [openCatatanId, setOpenCatatanId] = useState<string | null>(null);
  const range = useMemo(() => {
    if (section === "harian") return { from: date, to: date };
    if (section === "rekap") return monthRange(MONTH_PATTERN.test(month) ? month : currentMonth());
    return null;
  }, [date, month, section]);
  const { data, loading, error, busy, reload, mutate } = useAbsensi(range);
  const meta = SECTION_META[section];
  const isMasterAdmin = authUser?.role === "master_admin";

  if (!canAccessPage("absensi")) {
    return <MasterAdminGuard sectionLabel="Absensi Dosen & Staf" backHref={defaultHomeHref} />;
  }
  if (section === "pengaturan" && !isMasterAdmin) {
    return <MasterAdminGuard sectionLabel="Zona & Aturan Absensi" backHref="/absensi" />;
  }

  const openCatatan = [...(data?.catatan ?? []), ...(data?.menunggu ?? [])].find((c) => c.id === openCatatanId) ?? null;

  return (
    <div className="space-y-5">
      <PageHeader
        icon={UserCheck}
        title={meta.title}
        description={meta.description}
        actions={
          <>
            <Button type="button" variant="outline" size="sm" onClick={() => void reload()} disabled={loading}>
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Muat Ulang
            </Button>
            {section === "rekap" ? (
              <a href={`/api/absensi/export?month=${encodeURIComponent(month)}`} className={LINK_BUTTON_CLASS}>
                <Download className="w-4 h-4" aria-hidden="true" />
                Ekspor Excel
              </a>
            ) : null}
          </>
        }
      />

      {section === "harian" || section === "rekap" ? (
        <section
          aria-label="Pilih periode"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
        >
          {section === "harian" ? (
            <Input label="Tanggal" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
          ) : (
            <Input label="Bulan" type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
          )}
        </section>
      ) : null}

      {loading && !data ? <LoadingStateView message="Memuat data absensi..." /> : null}
      {error && !data ? (
        <ErrorStateView title="Gagal Memuat Absensi" description={error} onRetry={() => void reload()} />
      ) : null}

      {data ? (
        <>
          {section === "ringkasan" ? <RingkasanSection data={data} onOpenCatatan={setOpenCatatanId} /> : null}
          {section === "harian" ? <HarianSection data={data} onOpenCatatan={setOpenCatatanId} /> : null}
          {section === "verifikasi" ? (
            <VerifikasiSection data={data} busy={busy} mutate={mutate} onOpenCatatan={setOpenCatatanId} />
          ) : null}
          {section === "rekap" ? <RekapSection data={data} /> : null}
          {section === "peserta" ? <PesertaSection data={data} busy={busy} mutate={mutate} /> : null}
          {section === "pengaturan" ? <PengaturanSection data={data} busy={busy} mutate={mutate} /> : null}
        </>
      ) : null}

      <CatatanDrawer
        catatan={openCatatan}
        peserta={data?.peserta.find((p) => p.id === openCatatan?.peserta_id) ?? null}
        settings={data?.settings ?? null}
        busy={busy}
        mutate={mutate}
        onClose={() => setOpenCatatanId(null)}
      />
    </div>
  );
}
