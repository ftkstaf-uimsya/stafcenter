"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowUpRight, LayoutGrid, Settings2 } from "lucide-react";
import { ShortcutSettingsModal } from "@/components/akun/shortcut-settings-modal";
import { Button } from "@/components/ui/button";
import { ErrorStateView, LoadingStateView } from "@/components/ui/data-states";
import { EmbeddedPage } from "@/components/ui/embedded-page";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { resolveShortcuts, type Shortcut, type ShortcutId } from "@/lib/beranda/shortcuts";
import { useShortcuts } from "@/lib/beranda/use-shortcuts";
import { useSarpras } from "@/lib/supabase/sarpras-context";

const ACTIVE_STORAGE_KEY = "ftkuimsya.beranda.pintasanAktif";

const loading = () => <LoadingStateView message="Memuat halaman pintasan..." />;

const QuickLoanView = dynamic(
  () => import("@/components/sarpras/quick-loan-view").then((m) => m.QuickLoanView),
  { loading }
);
const InventarisFtkView = dynamic(
  () => import("@/components/inventaris-ftk/inventaris-ftk-view").then((m) => m.InventarisFtkView),
  { loading }
);
const JadwalKuliahView = dynamic(
  () => import("@/components/akademik/jadwal-kuliah-view").then((m) => m.JadwalKuliahView),
  { loading }
);
const RekapPerangkatView = dynamic(
  () => import("@/components/rekap-perangkat/rekap-perangkat-view").then((m) => m.RekapPerangkatView),
  { loading }
);
const PersetujuanView = dynamic(
  () => import("@/components/persuratan/persetujuan-view").then((m) => m.PersetujuanView),
  { loading }
);
const DashboardView = dynamic(
  () => import("@/components/sarpras/dashboard-view").then((m) => m.DashboardView),
  { loading }
);

const SHORTCUT_VIEWS: Record<ShortcutId, () => React.ReactElement> = {
  "pinjam-cepat": () => <QuickLoanView />,
  "inventaris-ftk-rekap": () => <InventarisFtkView section="rekap" />,
  "jadwal-kuliah": () => <JadwalKuliahView />,
  "rekap-perangkat": () => <RekapPerangkatView section="ringkasan" />,
  "persetujuan-tte": () => <PersetujuanView />,
  "dashboard-sarpras": () => <DashboardView />,
};

export function ShortcutPanel() {
  const { canAccessPage } = useSarpras();
  const { shortcutIds, error, reload, setShortcutIds } = useShortcuts();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const shortcuts = resolveShortcuts(shortcutIds ?? [], canAccessPage);

  return (
    <section aria-labelledby="pintasan" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="pintasan" className="text-base font-bold text-slate-900 dark:text-slate-100">
          Pintasan
        </h2>
        {shortcuts.length > 0 ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => setSettingsOpen(true)}>
            <Settings2 className="w-4 h-4" aria-hidden="true" />
            Atur
          </Button>
        ) : null}
      </div>

      {error ? (
        <ErrorStateView
          title="Pintasan Tidak Dapat Dimuat"
          description={error}
          onRetry={() => void reload()}
        />
      ) : shortcutIds === null ? (
        <LoadingStateView message="Memuat pintasan..." />
      ) : shortcuts.length > 0 ? (
        <ShortcutTabs shortcuts={shortcuts} />
      ) : (
        <div className="p-6 flex flex-col items-center gap-3 text-center rounded-xl border border-dashed border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900">
          <LayoutGrid className="w-8 h-8 text-campus-navy dark:text-sky-400" aria-hidden="true" />
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Belum ada pintasan. Pilih halaman yang sering dipakai agar langsung tampil di sini.
          </p>
          <Button type="button" onClick={() => setSettingsOpen(true)}>
            Atur Pintasan
          </Button>
        </div>
      )}

      {settingsOpen ? (
        <ShortcutSettingsModal onClose={() => setSettingsOpen(false)} onSaved={setShortcutIds} />
      ) : null}
    </section>
  );
}

function ShortcutTabs({ shortcuts }: { shortcuts: Shortcut[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Tab yang pernah dibuka tetap terpasang agar isian form tidak hilang saat berpindah.
  const [openedIds, setOpenedIds] = useState<ReadonlySet<ShortcutId>>(new Set());

  useEffect(() => {
    setSelectedId(localStorage.getItem(ACTIVE_STORAGE_KEY) ?? "");
  }, []);

  // null = pilihan tersimpan belum dibaca; menunggu agar tab pertama tidak dimuat sia-sia.
  const active =
    selectedId === null ? null : shortcuts.find(({ id }) => id === selectedId) ?? shortcuts[0];
  const activeId = active?.id;

  useEffect(() => {
    if (activeId) setOpenedIds((prev) => new Set(prev).add(activeId));
  }, [activeId]);

  if (!active) return null;

  const select = (id: ShortcutId) => {
    localStorage.setItem(ACTIVE_STORAGE_KEY, id);
    setSelectedId(id);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 overflow-x-auto scrollbar-none">
          <SegmentedTabs
            ariaLabel="Pilih pintasan"
            tabs={shortcuts}
            activeId={active.id}
            onChange={select}
            nowrap
          />
        </div>
        <Link
          href={active.href}
          className="min-h-[44px] px-3 shrink-0 self-start sm:self-auto inline-flex items-center gap-2 rounded-lg text-sm font-semibold text-campus-navy hover:underline dark:text-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
        >
          Buka Halaman Penuh
          <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      </div>

      <EmbeddedPage>
        {shortcuts
          .filter(({ id }) => id === active.id || openedIds.has(id))
          .map(({ id, label }) => (
            <div key={id} role="tabpanel" aria-label={label} hidden={id !== active.id}>
              {SHORTCUT_VIEWS[id]()}
            </div>
          ))}
      </EmbeddedPage>
    </div>
  );
}
