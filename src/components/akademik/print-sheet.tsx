"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FACULTY_NAME, formatPrintedAt } from "@/lib/akademik/print";
import { useSarpras } from "@/lib/supabase/sarpras-context";

interface PrintSheetProps {
  title: string;
  period: string;
  scope: string;
  children: React.ReactNode;
}

/**
 * Lembar cetak di luar tata letak aplikasi: tersembunyi di layar, hanya muncul saat body
 * memakai kelas printing-jadwal. Warna sengaja hitam-putih untuk kertas, tanpa varian gelap.
 */
export function PrintSheet({ title, period, scope, children }: PrintSheetProps) {
  const { authUser } = useSarpras();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return createPortal(
    <div className="jadwal-print-area hidden bg-white text-black text-[10pt] leading-snug" aria-hidden="true">
      <header className="mb-3 pb-2 border-b-2 border-black">
        <p className="text-[9pt] uppercase tracking-wider">{FACULTY_NAME}</p>
        <h1 className="text-[15pt] font-bold">{title}</h1>
        <p>{period}</p>
        {scope ? <p className="mt-1 text-[9pt]">{scope}</p> : null}
      </header>
      {children}
      <footer className="mt-4 pt-2 border-t border-black text-[8pt]">
        Dicetak {formatPrintedAt()}
        {authUser ? ` oleh ${authUser.fullName || authUser.username}` : ""}
      </footer>
    </div>,
    document.body
  );
}
