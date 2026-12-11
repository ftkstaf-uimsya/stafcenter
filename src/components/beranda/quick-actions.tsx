"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ClipboardPlus,
  type LucideIcon,
  QrCode,
  Search,
  Wrench,
} from "lucide-react";
import {
  BarcodeScannerModal,
  type ScanCodeOutcome,
} from "@/components/ui/barcode-scanner-modal";
import { useSarpras } from "@/lib/supabase/sarpras-context";

const ACTION_CLASS =
  "flex-1 min-w-0 min-h-[76px] flex flex-col items-center justify-center gap-1.5 px-1 py-2 rounded-lg text-xs leading-tight text-center font-semibold text-slate-900 hover:bg-slate-100 transition-colors duration-150 dark:text-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400";

function ActionContent({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <>
      <Icon
        className="w-6 h-6 text-campus-navy dark:text-sky-400"
        aria-hidden="true"
      />
      <span>{label}</span>
    </>
  );
}

export function QuickActions() {
  const router = useRouter();
  const { canAccessPage, setCommandSearchOpen } = useSarpras();
  const [scannerOpen, setScannerOpen] = useState(false);

  const canScan =
    canAccessPage("sirkulasi-invent") || canAccessPage("inventaris");
  const canQuickLoan =
    canAccessPage("sirkulasi-invent") || canAccessPage("peminjaman");

  // Pemindai sudah mengekstrak kode dari URL stiker sebelum memanggil fungsi ini.
  const openScannedItem = (code: string): ScanCodeOutcome => {
    setScannerOpen(false);
    router.push(`/scan/${encodeURIComponent(code)}`);
    return { status: "added", message: `Membuka detail ${code}.` };
  };

  return (
    <>
      <div role="group" aria-label="Aksi Cepat" className="flex gap-1 p-2 sm:p-3">
        {canScan ? (
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className={ACTION_CLASS}
          >
            <ActionContent icon={QrCode} label="Scan QR" />
          </button>
        ) : null}
        {canQuickLoan ? (
          <Link
            href="/sarpras/sirkulasi-invent/pinjam-cepat"
            className={ACTION_CLASS}
          >
            <ActionContent icon={ClipboardPlus} label="Pinjam Cepat" />
          </Link>
        ) : null}
        {canAccessPage("pemeliharaan") ? (
          <Link href="/sarpras/pemeliharaan" className={ACTION_CLASS}>
            <ActionContent icon={Wrench} label="Lapor Kerusakan" />
          </Link>
        ) : null}
        <button
          type="button"
          onClick={() => setCommandSearchOpen(true)}
          className={ACTION_CLASS}
        >
          <ActionContent icon={Search} label="Cari" />
        </button>
      </div>
      <BarcodeScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        title="Scan QR Code Barang"
        onScanCode={openScannedItem}
        singleScan
      />
    </>
  );
}
