"use client";

import React, { useEffect, useState } from "react";
import { Check, ExternalLink, X } from "lucide-react";
import { Drawer } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { DetailList } from "@/components/tugas-akhir/shared";
import { FormError } from "@/components/inventaris-ftk/shared";
import { AbsensiStatusBadge } from "@/components/absensi/status-badge";
import { locationLabel, timeFlag } from "@/components/absensi/shared";
import { googleMapsUrl } from "@/lib/absensi/geo";
import { KATEGORI_LABELS, KIND_LABELS, formatLongDate, jakartaDate, jakartaTime } from "@/lib/absensi/rekap";
import type { AbsensiMutation, MutationResult } from "@/lib/absensi/use-absensi";
import type { AbsensiCatatan, AbsensiPeserta, AbsensiSettings } from "@/types/absensi";

interface CatatanDrawerProps {
  catatan: AbsensiCatatan | null;
  peserta: AbsensiPeserta | null;
  settings: AbsensiSettings | null;
  busy: boolean;
  mutate: (mutation: AbsensiMutation) => Promise<MutationResult>;
  onClose: () => void;
}

function PhotoBlock({ catatan }: { catatan: AbsensiCatatan }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [catatan.id]);

  let message: string | null = null;
  if (catatan.photo_deleted) message = "Foto sudah dihapus otomatis karena melewati masa simpan.";
  else if (!catatan.has_photo) message = "Absen ini tidak menyertakan foto.";
  else if (failed) message = "Foto gagal dimuat. Coba tutup lalu buka lagi detail ini.";

  if (message) {
    return (
      <p className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">{message}</p>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- foto privat lewat signed URL singkat, bukan aset statis
    <img
      src={`/api/absensi/foto/${catatan.id}`}
      alt={`Foto absen ${catatan.kind}`}
      onError={() => setFailed(true)}
      className="w-full max-h-96 object-contain rounded-lg bg-slate-100 dark:bg-slate-800"
    />
  );
}

export function CatatanDrawer({ catatan, peserta, settings, busy, mutate, onClose }: CatatanDrawerProps) {
  const [error, setError] = useState("");
  useEffect(() => setError(""), [catatan?.id]);

  const decide = async (decision: "disahkan" | "ditolak") => {
    if (!catatan) return;
    setError("");
    const result = await mutate({ action: "verify_catatan", id: catatan.id, decision });
    if (!result.ok) setError(result.error);
  };

  const flag = catatan && peserta && settings ? timeFlag(catatan, peserta.kategori, settings) : null;

  return (
    <Drawer
      isOpen={Boolean(catatan)}
      onClose={onClose}
      title={catatan ? `Absen ${KIND_LABELS[catatan.kind]}` : "Detail Absen"}
      subtitle={peserta?.full_name}
      headerBadge={catatan ? <AbsensiStatusBadge status={catatan.status} /> : undefined}
      footer={
        catatan?.status === "menunggu" ? (
          <div className="flex justify-end gap-2">
            <Button type="button" variant="danger" onClick={() => void decide("ditolak")} disabled={busy}>
              <X className="w-4 h-4" aria-hidden="true" />
              Tolak
            </Button>
            <Button type="button" onClick={() => void decide("disahkan")} disabled={busy}>
              <Check className="w-4 h-4" aria-hidden="true" />
              Sahkan
            </Button>
          </div>
        ) : undefined
      }
    >
      {catatan ? (
        <div className="space-y-4">
          <PhotoBlock catatan={catatan} />
          <FormError message={error} />
          <DetailList
            items={[
              { label: "Nama", value: peserta?.full_name },
              { label: "NIPY", value: peserta?.nipy, mono: true },
              { label: "Kategori", value: peserta ? `${KATEGORI_LABELS[peserta.kategori]} · ${peserta.jabatan}` : null },
              { label: "Tanggal", value: formatLongDate(catatan.attendance_date) },
              { label: "Jam", value: `${jakartaTime(catatan.recorded_at)} WIB${flag ? ` (${flag})` : ""}`, mono: true },
              { label: "Lokasi", value: locationLabel(catatan) },
              { label: "Akurasi GPS", value: `±${Math.round(catatan.accuracy_m)} m`, mono: true },
              {
                label: "Koordinat",
                value: (
                  <a
                    href={googleMapsUrl(catatan.latitude, catatan.longitude)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 min-h-[44px] font-mono text-campus-navy dark:text-sky-300 hover:underline"
                  >
                    {catatan.latitude.toFixed(6)}, {catatan.longitude.toFixed(6)}
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="sr-only">(buka di Google Maps)</span>
                  </a>
                ),
              },
              { label: "Keterangan", value: catatan.keterangan },
              {
                label: "Perangkat",
                value: catatan.shared_device
                  ? "Perangkat yang sama dipakai absen peserta lain pada hari ini. Periksa fotonya."
                  : "Normal",
              },
              {
                label: "Diputuskan",
                value: catatan.verified_at ? `${formatLongDate(jakartaDate(catatan.verified_at))}, ${jakartaTime(catatan.verified_at)}` : null,
              },
            ]}
          />
        </div>
      ) : null}
    </Drawer>
  );
}
