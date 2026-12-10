"use client";

import React from "react";
import { ExternalLink } from "lucide-react";
import { Drawer } from "@/components/ui/drawer";
import { SuratStatusBadge } from "@/components/persuratan/surat-status-badge";
import { formatTanggalIndonesia, formatTimestampWib } from "@/lib/persuratan/numbering";
import type { PersuratanData, SuratDokumen } from "@/types/persuratan";

interface SuratDetailDrawerProps {
  surat: SuratDokumen | null;
  data: PersuratanData;
  onClose: () => void;
  footer?: React.ReactNode;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-3 py-2 text-sm">
      <dt className="text-slate-600 dark:text-slate-400">{label}</dt>
      <dd className="text-slate-900 dark:text-slate-100 break-words">{children}</dd>
    </div>
  );
}

export function SuratDetailDrawer({ surat, data, onClose, footer }: SuratDetailDrawerProps) {
  if (!surat) return null;
  const klasifikasi = data.klasifikasi.find((k) => k.id === surat.klasifikasi_id);
  const signer = data.signers.find((s) => s.official_id === surat.signer_official_id);
  const batch = data.batches.find((b) => b.id === surat.batch_id);
  const isIssued = surat.status === "terbit" || surat.status === "arsip" || surat.status === "dicabut";

  return (
    <Drawer
      isOpen
      onClose={onClose}
      title={surat.perihal || "Tanpa perihal"}
      subtitle={surat.nomor_surat || "Nomor terbit setelah disetujui"}
      headerBadge={<SuratStatusBadge status={surat.status} />}
      footer={footer}
    >
      <div className="space-y-4">
        {surat.catatan_revisi && surat.status === "revisi" ? (
          <p className="px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <span className="font-semibold">Catatan revisi:</span> {surat.catatan_revisi}
          </p>
        ) : null}
        {surat.status === "dicabut" ? (
          <p className="px-3 py-2 rounded-lg border border-red-300 bg-red-50 text-xs text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
            <span className="font-semibold">Dicabut {formatTimestampWib(surat.revoked_at)}:</span> {surat.revoked_reason}
          </p>
        ) : null}
        <dl className="divide-y divide-slate-100 dark:divide-slate-800">
          <Row label="Nomor">
            <span className="font-mono">{surat.nomor_surat || "-"}</span>
          </Row>
          <Row label="Tanggal">{formatTanggalIndonesia(surat.tanggal_surat)}</Row>
          <Row label="Klasifikasi">{klasifikasi ? `${klasifikasi.kode} — ${klasifikasi.nama}` : "-"}</Row>
          <Row label="Tujuan">{surat.tujuan || "-"}</Row>
          <Row label="Sifat">{surat.sifat}</Row>
          <Row label="Lampiran">{surat.lampiran_text || "-"}</Row>
          <Row label="Penandatangan">
            {surat.signer_name || signer?.full_name || "-"}
            {surat.signer_position || signer?.position_title ? (
              <span className="block text-xs text-slate-600 dark:text-slate-400">
                {surat.signer_position || signer?.position_title}
              </span>
            ) : null}
          </Row>
          {batch ? (
            <Row label="Batch">
              {batch.judul}
              <span className="block text-xs font-mono text-slate-600 dark:text-slate-400">
                Nomor induk {batch.nomor_induk}, sub {surat.nomor_sub}
              </span>
            </Row>
          ) : null}
          <Row label="Cara Dibuat">{surat.source_mode === "upload" ? "PDF unggahan" : "Ditulis di aplikasi"}</Row>
          {isIssued ? (
            <>
              <Row label="Disetujui">{formatTimestampWib(surat.signed_at)}</Row>
              <Row label="Kode QR">
                <a
                  href={`/verifikasi-surat/${surat.verification_token}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-campus-navy underline dark:text-sky-400"
                >
                  {surat.verification_token}
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </Row>
              <Row label="Sidik Dokumen">
                <span className="font-mono text-xs">{surat.document_hash.slice(0, 12).toUpperCase()}</span>
              </Row>
            </>
          ) : null}
        </dl>
        {surat.source_mode === "upload" ? (
          <div className="flex flex-wrap gap-2">
            {surat.signed_file_path ? (
              <a
                href={`/api/persuratan/file/${surat.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Buka PDF Bertanda QR
              </a>
            ) : null}
            {surat.file_path ? (
              <a
                href={`/api/persuratan/file/${surat.id}?variant=original`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Buka PDF Asli
              </a>
            ) : null}
          </div>
        ) : (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 max-h-72 overflow-auto">
            <p className="text-xs whitespace-pre-wrap font-serif text-slate-900 dark:text-slate-100">{surat.content_body || "(isi kosong)"}</p>
          </div>
        )}
      </div>
    </Drawer>
  );
}
