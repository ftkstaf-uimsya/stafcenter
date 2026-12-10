"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Printer } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { SuratDocument } from "@/components/persuratan/surat-document";
import type { PersuratanData, SuratDokumen } from "@/types/persuratan";

interface SuratPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  letters: SuratDokumen[];
  data: PersuratanData;
}

export function SuratPrintModal({ isOpen, onClose, letters, data }: SuratPrintModalProps) {
  const [mounted, setMounted] = useState(false);
  const printable = letters.filter((s) => s.source_mode === "in_app");

  useEffect(() => {
    setMounted(true);
    const cleanup = () => document.body.classList.remove("printing-surat");
    window.addEventListener("afterprint", cleanup);
    return () => {
      window.removeEventListener("afterprint", cleanup);
      cleanup();
    };
  }, []);

  const handlePrint = () => {
    document.body.classList.add("printing-surat");
    window.print();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={printable.length > 1 ? `Pratinjau ${printable.length} Surat` : "Pratinjau Surat"}
      description="Ukuran kertas A4. Pada dialog cetak, pilih skala 100% dan matikan header/footer browser."
      maxWidthClass="max-w-5xl"
    >
      <div className="space-y-4">
        <div className="flex justify-end">
          <Button onClick={handlePrint} disabled={printable.length === 0}>
            <Printer className="w-4 h-4" aria-hidden="true" />
            Cetak
          </Button>
        </div>
        {printable.length < letters.length ? (
          <p className="text-xs text-amber-800 dark:text-amber-300">
            {letters.length - printable.length} surat berupa PDF unggahan; buka PDF-nya dari detail surat.
          </p>
        ) : null}
        <div className="overflow-x-auto bg-slate-100 dark:bg-slate-950 rounded-lg p-4">
          {printable.map((surat) => (
            <SuratDocument key={surat.id} surat={surat} data={data} />
          ))}
        </div>
      </div>
      {isOpen && mounted
        ? createPortal(
            <div className="surat-print-area hidden" aria-hidden="true">
              {printable.map((surat) => (
                <SuratDocument key={surat.id} surat={surat} data={data} />
              ))}
            </div>,
            document.body
          )
        : null}
    </Modal>
  );
}
