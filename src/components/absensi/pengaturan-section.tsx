"use client";

import React, { useEffect, useState } from "react";
import { ExternalLink, LocateFixed, MapPinned, Pencil, Plus, Trash2 } from "lucide-react";
import { WEEKDAY_LABELS } from "@/lib/absensi/rekap";
import { googleMapsUrl } from "@/lib/absensi/geo";
import type { AbsensiMutation, MutationResult, SettingsFields, ZonaFields } from "@/lib/absensi/use-absensi";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { FormError, SectionCard } from "@/components/inventaris-ftk/shared";
import type { AbsensiAdminData, AbsensiZona } from "@/types/absensi";

interface PengaturanSectionProps {
  data: AbsensiAdminData;
  busy: boolean;
  mutate: (mutation: AbsensiMutation) => Promise<MutationResult>;
}

interface ZonaDraft {
  nama: string;
  latitude: string;
  longitude: string;
  radius_m: string;
  is_active: boolean;
}

const toDraft = (zona: AbsensiZona | null): ZonaDraft => ({
  nama: zona?.nama ?? "",
  latitude: zona ? String(zona.latitude) : "",
  longitude: zona ? String(zona.longitude) : "",
  radius_m: zona ? String(zona.radius_m) : "150",
  is_active: zona?.is_active ?? true,
});

function ZonaFormModal({
  zona,
  isOpen,
  busy,
  mutate,
  onClose,
}: {
  zona: AbsensiZona | null;
  isOpen: boolean;
  busy: boolean;
  mutate: PengaturanSectionProps["mutate"];
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<ZonaDraft>(() => toDraft(zona));
  const [error, setError] = useState("");
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setDraft(toDraft(zona));
    setError("");
  }, [isOpen, zona]);

  const set = <K extends keyof ZonaDraft>(key: K, value: ZonaDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const useMyLocation = () => {
    if (!("geolocation" in navigator)) {
      setError("Browser ini tidak mendukung lokasi.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setDraft((d) => ({ ...d, latitude: pos.coords.latitude.toFixed(6), longitude: pos.coords.longitude.toFixed(6) }));
      },
      () => {
        setLocating(false);
        setError("Lokasi tidak bisa dibaca. Izinkan akses lokasi lalu coba lagi.");
      },
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 }
    );
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    const fields: ZonaFields = {
      ...(zona ? { id: zona.id } : {}),
      nama: draft.nama,
      latitude: Number(draft.latitude),
      longitude: Number(draft.longitude),
      radius_m: Number(draft.radius_m),
      is_active: draft.is_active,
    };
    const result = await mutate({ action: "save_zona", ...fields });
    if (result.ok) onClose();
    else setError(result.error);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={zona ? "Ubah Zona" : "Tambah Zona"}
      description="Zona berbentuk lingkaran: titik tengah kampus dan radius dalam meter."
    >
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <Input label="Nama Zona" value={draft.nama} onChange={(e) => set("nama", e.target.value)} required maxLength={80} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Latitude"
            inputMode="decimal"
            value={draft.latitude}
            onChange={(e) => set("latitude", e.target.value)}
            required
          />
          <Input
            label="Longitude"
            inputMode="decimal"
            value={draft.longitude}
            onChange={(e) => set("longitude", e.target.value)}
            required
          />
        </div>
        <Button type="button" variant="outline" size="sm" onClick={useMyLocation} disabled={locating}>
          <LocateFixed className="w-4 h-4" aria-hidden="true" />
          {locating ? "Membaca lokasi..." : "Pakai Lokasi Saya Sekarang"}
        </Button>
        <Input
          label="Radius (meter)"
          type="number"
          min={30}
          max={2000}
          value={draft.radius_m}
          onChange={(e) => set("radius_m", e.target.value)}
          hint="30–2000 m. Beri kelonggaran ±20 m untuk galat GPS ponsel."
          required
        />
        <label className="flex items-center gap-3 min-h-[44px] text-sm text-slate-900 dark:text-slate-100">
          <input
            type="checkbox"
            checked={draft.is_active}
            onChange={(e) => set("is_active", e.target.checked)}
            className="w-5 h-5 accent-campus-navy dark:accent-sky-400"
          />
          Zona aktif
        </label>
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" disabled={busy}>
            Simpan
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function SettingsForm({ data, busy, mutate }: PengaturanSectionProps) {
  const [fields, setFields] = useState<SettingsFields>(data.settings);
  const [error, setError] = useState("");

  useEffect(() => setFields(data.settings), [data.settings]);

  const set = <K extends keyof SettingsFields>(key: K, value: SettingsFields[K]) => setFields((f) => ({ ...f, [key]: value }));
  const toggleDay = (day: number) =>
    set(
      "libur_mingguan",
      fields.libur_mingguan.includes(day) ? fields.libur_mingguan.filter((d) => d !== day) : [...fields.libur_mingguan, day].sort()
    );

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    const result = await mutate({
      action: "save_settings",
      staf_batas_datang: fields.staf_batas_datang,
      staf_batas_pulang: fields.staf_batas_pulang,
      libur_mingguan: fields.libur_mingguan,
      max_accuracy_m: Number(fields.max_accuracy_m),
      foto_retensi_hari: Number(fields.foto_retensi_hari),
    });
    if (!result.ok) setError(result.error);
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <Input
          label="Batas Datang Staf (WIB)"
          type="time"
          value={fields.staf_batas_datang}
          onChange={(e) => set("staf_batas_datang", e.target.value)}
          required
        />
        <Input
          label="Batas Pulang Staf (WIB)"
          type="time"
          value={fields.staf_batas_pulang}
          onChange={(e) => set("staf_batas_pulang", e.target.value)}
          required
        />
        <Input
          label="Akurasi GPS Maksimal (m)"
          type="number"
          min={10}
          max={1000}
          value={fields.max_accuracy_m}
          onChange={(e) => set("max_accuracy_m", Number(e.target.value))}
          hint="Absen ditolak bila GPS kurang akurat"
          required
        />
        <Input
          label="Simpan Foto (hari)"
          type="number"
          min={7}
          max={365}
          value={fields.foto_retensi_hari}
          onChange={(e) => set("foto_retensi_hari", Number(e.target.value))}
          hint="Foto lebih lama dihapus otomatis"
          required
        />
      </div>
      <fieldset>
        <legend className="text-sm font-medium text-slate-900 dark:text-slate-100">Libur Mingguan</legend>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Hari ini tidak dihitung tanpa keterangan. Libur nasional mengikuti kalender libur aplikasi.
        </p>
        <div className="mt-2 flex flex-wrap gap-x-4">
          {WEEKDAY_LABELS.map((label, day) => (
            <label key={label} className="flex items-center gap-2 min-h-[44px] text-sm text-slate-900 dark:text-slate-100">
              <input
                type="checkbox"
                checked={fields.libur_mingguan.includes(day)}
                onChange={() => toggleDay(day)}
                className="w-5 h-5 accent-campus-navy dark:accent-sky-400"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <FormError message={error} />
      <div className="flex justify-end">
        <Button type="submit" disabled={busy}>
          Simpan Aturan
        </Button>
      </div>
    </form>
  );
}

export function PengaturanSection({ data, busy, mutate }: PengaturanSectionProps) {
  const [editing, setEditing] = useState<AbsensiZona | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<AbsensiZona | null>(null);
  const [deleteError, setDeleteError] = useState("");

  const openForm = (zona: AbsensiZona | null) => {
    setEditing(zona);
    setFormOpen(true);
  };

  const columns: DataTableColumn<AbsensiZona>[] = [
    { key: "nama", header: "Zona", render: (z) => <span className="font-semibold">{z.nama}</span> },
    {
      key: "titik",
      header: "Titik Tengah",
      render: (z) => (
        <a
          href={googleMapsUrl(z.latitude, z.longitude)}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[44px] inline-flex items-center gap-1.5 font-mono text-xs text-campus-navy dark:text-sky-300 hover:underline"
        >
          {z.latitude.toFixed(6)}, {z.longitude.toFixed(6)}
          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="sr-only">(buka di Google Maps)</span>
        </a>
      ),
    },
    { key: "radius", header: "Radius", render: (z) => <span className="font-mono">{z.radius_m} m</span> },
    {
      key: "status",
      header: "Status",
      render: (z) => (z.is_active ? <Badge tone="success">Aktif</Badge> : <Badge tone="neutral">Nonaktif</Badge>),
    },
    {
      key: "aksi",
      header: "Aksi",
      render: (z) => (
        <div className="flex flex-wrap gap-1.5">
          <Button type="button" size="sm" variant="ghost" onClick={() => openForm(z)} aria-label={`Ubah ${z.nama}`}>
            <Pencil className="w-4 h-4" aria-hidden="true" />
            Ubah
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setDeleteError("");
              setDeleting(z);
            }}
            aria-label={`Hapus ${z.nama}`}
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Hapus
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <SectionCard
        title="Zona Lokasi Kampus"
        actions={
          <Button type="button" size="sm" onClick={() => openForm(null)}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            Tambah Zona
          </Button>
        }
      >
        <p className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-400">
          <MapPinned className="w-4 h-4 shrink-0" aria-hidden="true" />
          Absen di dalam salah satu zona aktif langsung sah. Di luar zona tetap tercatat dengan keterangan dan menunggu verifikasi admin.
        </p>
        <DataTable
          columns={columns}
          data={data.zona}
          rowKey={(z) => z.id}
          emptyTitle="Belum ada zona"
          emptyDescription="Tanpa zona aktif, semua absen masuk antrean verifikasi."
        />
      </SectionCard>

      <SectionCard title="Aturan Absensi">
        <SettingsForm data={data} busy={busy} mutate={mutate} />
      </SectionCard>

      <ZonaFormModal zona={editing} isOpen={formOpen} busy={busy} mutate={mutate} onClose={() => setFormOpen(false)} />
      <ConfirmDeleteModal
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Hapus Zona"
        targetBadge="Zona"
        targetName={deleting?.nama ?? ""}
        impactNotes={[
          "Absen lama tetap menyimpan nama zona saat itu.",
          "Absen baru di area ini akan dianggap di luar zona. Nonaktifkan zona bila hanya ingin menutup sementara.",
        ]}
        errorMessage={deleteError}
        isSubmitting={busy}
        onConfirm={async () => {
          if (!deleting) return;
          const result = await mutate({ action: "delete_zona", id: deleting.id });
          if (result.ok) setDeleting(null);
          else setDeleteError(result.error);
        }}
      />
    </div>
  );
}
