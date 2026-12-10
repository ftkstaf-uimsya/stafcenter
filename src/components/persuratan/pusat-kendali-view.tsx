"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Camera, LayoutTemplate, QrCode, Search, Send, ShieldCheck, Signature } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { BarcodeScannerModal, type ScanCodeOutcome } from "@/components/ui/barcode-scanner-modal";
import { ErrorStateView } from "@/components/ui/data-states";
import { PersuratanGate } from "@/components/persuratan/persuratan-gate";
import { SuratDetailDrawer } from "@/components/persuratan/surat-detail-drawer";
import { SectionCard } from "@/components/persuratan/form-fields";
import { SURAT_STATUS_LABEL } from "@/lib/persuratan/status";
import { usePersuratan } from "@/lib/persuratan/use-persuratan";
import { parseScanInput, verifyInAppSuratHash } from "@/lib/persuratan/verification";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import type { PersuratanData, SuratDokumen } from "@/types/persuratan";

export function PusatKendaliView() {
  const { canAccessPage } = useSarpras();
  const hasAccess =
    canAccessPage("persuratan-keluar") || canAccessPage("persuratan-ttd") || canAccessPage("persuratan-template");

  return (
    <div className="space-y-5">
      <PageHeader
        icon={QrCode}
        title="Pusat Kendali Persuratan"
        description="Pindai QR surat untuk memeriksa keasliannya, pantau antrian, dan audit integritas surat yang sudah terbit."
      />
      {hasAccess ? (
        <PusatKendaliLoader />
      ) : (
        <ErrorStateView
          title="Tidak ada akses Persuratan"
          description="Minta Master Admin memberi izin salah satu halaman Persuratan di Akun Staf."
          onRetry={() => window.location.reload()}
        />
      )}
    </div>
  );
}

function PusatKendaliLoader() {
  const { data, loading, error, reload } = usePersuratan();
  return (
    <PersuratanGate data={data} loading={loading} error={error} onRetry={() => void reload()}>
      {(loaded) => <PusatKendaliContent data={loaded} />}
    </PersuratanGate>
  );
}

type ScanResult = { input: string; surat: SuratDokumen | null };
type AuditState = { checked: number; mismatched: SuratDokumen[]; skippedPdf: number } | null;

function findSurat(data: PersuratanData, raw: string): SuratDokumen | null {
  const parsed = parseScanInput(raw);
  if (!parsed) return null;
  if (parsed.kind === "token") {
    return data.dokumen.find((s) => s.verification_token === parsed.value) ?? null;
  }
  const nomor = parsed.value.toUpperCase();
  return data.dokumen.find((s) => s.nomor_surat.toUpperCase() === nomor) ?? null;
}

function PusatKendaliContent({ data }: { data: PersuratanData }) {
  const { canAccessPage } = useSarpras();
  const [scanInput, setScanInput] = useState("");
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [audit, setAudit] = useState<AuditState>(null);
  const [auditing, setAuditing] = useState(false);

  const summary = useMemo(() => {
    const count = (match: (s: SuratDokumen) => boolean) => data.dokumen.filter(match).length;
    const officialId = data.viewer.officialId;
    return [
      { label: "Draft & Revisi", value: count((s) => s.status === "draft" || s.status === "revisi") },
      { label: "Menunggu TTE", value: count((s) => s.status === "menunggu_ttd") },
      ...(officialId
        ? [{ label: "Menunggu Persetujuan Saya", value: count((s) => s.status === "menunggu_ttd" && s.signer_official_id === officialId) }]
        : []),
      { label: "Terbit", value: count((s) => s.status === "terbit") },
      { label: "Dicabut", value: count((s) => s.status === "dicabut") },
    ];
  }, [data]);

  const runScan = (raw: string): SuratDokumen | null => {
    const surat = findSurat(data, raw);
    setScanResult({ input: raw.trim(), surat });
    return surat;
  };

  const handleCameraScan = (raw: string): ScanCodeOutcome => {
    const surat = runScan(raw);
    if (surat) setScannerOpen(false);
    return surat
      ? { status: "added", message: `${surat.perihal} — ${SURAT_STATUS_LABEL[surat.status]}` }
      : { status: "not_found", message: "Kode tidak cocok dengan surat mana pun." };
  };

  const runAudit = async () => {
    setAuditing(true);
    const issued = data.dokumen.filter((s) => s.document_hash && (s.status === "terbit" || s.status === "arsip" || s.status === "dicabut"));
    const inApp = issued.filter((s) => s.source_mode === "in_app");
    const results = await Promise.all(inApp.map(async (s) => ({ surat: s, ok: await verifyInAppSuratHash(s) })));
    setAudit({
      checked: inApp.length,
      mismatched: results.filter((r) => !r.ok).map((r) => r.surat),
      skippedPdf: issued.length - inApp.length,
    });
    setAuditing(false);
  };

  const links = [
    { href: "/tata-usaha/persuratan/surat-keluar", label: "Surat Keluar", icon: Send, key: "persuratan-keluar" as const },
    { href: "/tata-usaha/persuratan/persetujuan", label: "Persetujuan TTE", icon: Signature, key: "persuratan-ttd" as const },
    { href: "/tata-usaha/persuratan/template", label: "Template & Penomoran", icon: LayoutTemplate, key: "persuratan-template" as const },
  ].filter((link) => canAccessPage(link.key));

  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {summary.map((item) => (
          <div key={item.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs text-slate-600 dark:text-slate-400">{item.label}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">{item.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SectionCard
          title="Scan QR Surat"
          description="Arahkan pemindai USB ke kolom ini, tempel tautan QR, ketik kode SRT-…, atau nomor surat."
          actions={
            <Button variant="outline" size="sm" onClick={() => setScannerOpen(true)}>
              <Camera className="w-4 h-4" aria-hidden="true" />
              Kamera
            </Button>
          }
        >
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (scanInput.trim()) runScan(scanInput);
              setScanInput("");
            }}
          >
            <input
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              aria-label="Kode QR atau nomor surat"
              placeholder="SRT-XXXX-XXXX-XXXX"
              autoComplete="off"
              className="min-h-[44px] flex-1 min-w-0 px-3 py-2 text-sm font-mono rounded-lg border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
            />
            <Button type="submit">
              <Search className="w-4 h-4" aria-hidden="true" />
              Periksa
            </Button>
          </form>
          {scanResult ? (
            <div className="mt-4" aria-live="polite">
              {scanResult.surat ? (
                <button
                  type="button"
                  onClick={() => setActiveId(scanResult.surat?.id ?? null)}
                  className="w-full text-left rounded-lg border border-slate-200 dark:border-slate-700 p-3 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {SURAT_STATUS_LABEL[scanResult.surat.status]}
                  </p>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">{scanResult.surat.perihal}</p>
                  <p className="text-xs font-mono text-slate-700 dark:text-slate-300">{scanResult.surat.nomor_surat || "Belum bernomor"}</p>
                </button>
              ) : (
                <p role="alert" className="text-sm text-red-700 dark:text-red-400">
                  Tidak ada surat untuk <span className="font-mono">{scanResult.input}</span>.
                </p>
              )}
            </div>
          ) : null}
        </SectionCard>

        <SectionCard
          title="Audit Integritas"
          description="Menghitung ulang sidik (SHA-256) surat terbit yang ditulis di aplikasi dan membandingkannya dengan sidik saat disetujui."
          actions={
            <Button variant="outline" size="sm" disabled={auditing} onClick={() => void runAudit()}>
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              {auditing ? "Memeriksa..." : "Jalankan Audit"}
            </Button>
          }
        >
          {audit ? (
            <div className="space-y-2 text-sm text-slate-900 dark:text-slate-100" aria-live="polite">
              <p>
                {audit.checked} surat diperiksa,{" "}
                <span className={audit.mismatched.length > 0 ? "font-bold text-red-700 dark:text-red-400" : "font-bold text-emerald-700 dark:text-emerald-400"}>
                  {audit.mismatched.length} tidak cocok
                </span>
                .
              </p>
              {audit.skippedPdf > 0 ? (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {audit.skippedPdf} surat PDF unggahan tidak diperiksa di sini; sidiknya mengikat isi berkas PDF bertanda QR.
                </p>
              ) : null}
              {audit.mismatched.map((s) => (
                <button key={s.id} type="button" onClick={() => setActiveId(s.id)} className="block text-left text-xs text-red-700 underline dark:text-red-400">
                  {s.nomor_surat} — {s.perihal}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-600 dark:text-slate-400">Belum dijalankan.</p>
          )}
        </SectionCard>
      </div>

      {links.length > 0 ? (
        <nav aria-label="Halaman persuratan" className="flex flex-wrap gap-2">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="inline-flex min-h-[44px] items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <link.icon className="w-4 h-4" aria-hidden="true" />
              {link.label}
            </Link>
          ))}
        </nav>
      ) : null}

      <BarcodeScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        title="Scan QR Surat"
        onScanCode={handleCameraScan}
      />
      <SuratDetailDrawer
        surat={data.dokumen.find((s) => s.id === activeId) ?? null}
        data={data}
        onClose={() => setActiveId(null)}
      />
    </>
  );
}
