"use client";

import React, { useEffect, useState } from "react";
import { generateQrDataUrl } from "@/lib/barcode/render-codes";
import { formatTanggalIndonesia } from "@/lib/persuratan/numbering";
import { splitSuratPages } from "@/lib/persuratan/template";
import { buildVerificationUrl } from "@/lib/persuratan/verification";
import type { PersuratanData, SuratDokumen } from "@/types/persuratan";

const ISSUED_STATUSES = new Set(["terbit", "arsip", "dicabut"]);

function useVerificationQr(surat: SuratDokumen, enabled: boolean): string {
  const [qr, setQr] = useState("");
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void generateQrDataUrl(buildVerificationUrl(surat.verification_token, window.location.origin)).then(
      (url) => {
        if (active) setQr(url);
      }
    );
    return () => {
      active = false;
    };
  }, [enabled, surat.verification_token]);
  return qr;
}

function Kop({ data }: { data: PersuratanData }) {
  const { settings, kopImageUrl } = data;
  if (settings.kop_mode === "gambar") {
    return kopImageUrl ? (
      // eslint-disable-next-line @next/next/no-img-element -- signed URL privat berumur pendek, tidak cocok untuk optimasi next/image
      <img src={kopImageUrl} alt="Kop surat" className="w-full h-auto block" />
    ) : (
      <div className="py-6 text-center text-xs text-slate-500 border border-dashed border-slate-300">
        Gambar kop belum diunggah di Template &amp; Penomoran.
      </div>
    );
  }
  return (
    <div className="text-center pb-2 border-b-[3px] border-double border-slate-900">
      {settings.kop_baris_1 ? <p className="text-[14pt] font-bold uppercase">{settings.kop_baris_1}</p> : null}
      {settings.kop_baris_2 ? <p className="text-[16pt] font-bold uppercase">{settings.kop_baris_2}</p> : null}
      {settings.kop_baris_3 ? <p className="text-[10pt]">{settings.kop_baris_3}</p> : null}
      {settings.kop_baris_4 ? <p className="text-[10pt]">{settings.kop_baris_4}</p> : null}
    </div>
  );
}

type BodyBlock = { kind: "text"; text: string } | { kind: "fields"; rows: [string, string][] };

// Baris "Label<TAB>: isi" atau "Label<2+ spasi>: isi" dirender sebagai tabel agar titik dua sejajar seperti surat Word.
const FIELD_LINE = /^(\S[^\t:]*?)(?:\t+| {2,}):[ \t]?(.*)$/;

function toBodyBlocks(text: string): BodyBlock[] {
  const blocks: BodyBlock[] = [];
  for (const line of text.split("\n")) {
    const match = FIELD_LINE.exec(line);
    const last = blocks[blocks.length - 1];
    if (match) {
      const row: [string, string] = [match[1].trim(), match[2]];
      if (last?.kind === "fields") last.rows.push(row);
      else blocks.push({ kind: "fields", rows: [row] });
    } else if (last?.kind === "text") {
      last.text += `\n${line}`;
    } else {
      blocks.push({ kind: "text", text: line });
    }
  }
  return blocks;
}

function SuratBody({ text }: { text: string }) {
  return (
    <div>
      {toBodyBlocks(text).map((block, index) =>
        block.kind === "text" ? (
          <div key={index} className="whitespace-pre-wrap text-justify">
            {block.text}
          </div>
        ) : (
          <table key={index} className="my-1 ml-[10mm]">
            <tbody>
              {block.rows.map(([label, value], rowIndex) => (
                <tr key={rowIndex}>
                  <td className="pr-2 align-top whitespace-nowrap">{label}</td>
                  <td className="pr-2 align-top">:</td>
                  <td className="align-top">{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      )}
    </div>
  );
}

interface SuratDocumentProps {
  surat: SuratDokumen;
  data: PersuratanData;
}

// Lembar surat A4 untuk pratinjau dan cetak. Memakai huruf serif karena ini dokumen resmi, bukan UI aplikasi.
export function SuratDocument({ surat, data }: SuratDocumentProps) {
  const isIssued = ISSUED_STATUSES.has(surat.status);
  const qr = useVerificationQr(surat, isIssued);
  const pages = splitSuratPages(surat.content_body);
  const signer = data.signers.find((s) => s.official_id === surat.signer_official_id);
  const signerName = surat.signer_name || signer?.full_name || "(pejabat belum dipilih)";
  const signerPosition = surat.signer_position || signer?.position_title || "";
  const idLabel = surat.signer_id_label || signer?.id_label;
  const idNumber = surat.signer_id_number || signer?.id_number;
  const { settings } = data;
  const pageStyle: React.CSSProperties = {
    width: "210mm",
    minHeight: "297mm",
    paddingTop: `${settings.margin_top_mm}mm`,
    paddingRight: `${settings.margin_right_mm}mm`,
    paddingBottom: `${settings.margin_bottom_mm}mm`,
    paddingLeft: `${settings.margin_left_mm}mm`,
  };

  return (
    <>
      {pages.map((pageText, index) => {
        const isFirst = index === 0;
        const isLast = index === pages.length - 1;
        return (
          <div
            key={index}
            className="surat-page relative mx-auto mb-6 bg-white text-black font-serif text-[12pt] leading-[1.5] border border-slate-300 dark:border-slate-700"
            style={pageStyle}
          >
            {surat.status === "dicabut" ? (
              <div className="absolute top-[40%] left-0 right-0 text-center text-[48pt] font-bold text-red-600/25 -rotate-12 pointer-events-none select-none">
                DICABUT
              </div>
            ) : null}
            {isFirst ? (
              <>
                <Kop data={data} />
                <table className="mt-4 mb-4 text-[12pt]">
                  <tbody>
                    <tr>
                      <td className="pr-2 align-top w-[4.5rem]">Nomor</td>
                      <td className="pr-2 align-top">:</td>
                      <td className="align-top">
                        {surat.nomor_surat || (
                          <span className="italic text-slate-500">(terbit setelah disetujui)</span>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td className="pr-2 align-top">Lamp.</td>
                      <td className="pr-2 align-top">:</td>
                      <td className="align-top">{surat.lampiran_text || "-"}</td>
                    </tr>
                    <tr>
                      <td className="pr-2 align-top">Hal</td>
                      <td className="pr-2 align-top">:</td>
                      <td className="align-top font-bold">{surat.perihal}</td>
                    </tr>
                  </tbody>
                </table>
              </>
            ) : null}
            <SuratBody text={pageText} />
            {isLast ? (
              <div className="mt-6 ml-auto w-[85mm]">
                <p>
                  {settings.tempat_surat ? `${settings.tempat_surat}, ` : ""}
                  {formatTanggalIndonesia(surat.tanggal_surat)}
                </p>
                <p>{signerPosition}</p>
                <div className="my-2 h-[28mm] w-[28mm]">
                  {isIssued && qr ? (
                    // eslint-disable-next-line @next/next/no-img-element -- QR dibuat lokal sebagai data URL
                    <img src={qr} alt={`QR verifikasi ${surat.verification_token}`} className="h-full w-full" />
                  ) : (
                    <div className="h-full w-full border border-dashed border-slate-400 flex items-center justify-center text-center text-[8pt] text-slate-500 p-1 font-sans">
                      QR TTE muncul setelah disetujui
                    </div>
                  )}
                </div>
                <p className="font-bold underline">{signerName}</p>
                {idLabel && idNumber ? <p>{`${idLabel}. ${idNumber}`}</p> : null}
              </div>
            ) : null}
          </div>
        );
      })}
    </>
  );
}
