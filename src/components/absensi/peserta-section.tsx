"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Copy, MessageCircle, Pencil, QrCode, RefreshCw, UserPlus, Users } from "lucide-react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import { generateQrDataUrl } from "@/lib/barcode/render-codes";
import { toWhatsAppNumber } from "@/lib/rekap-perangkat/perangkat";
import { KATEGORI_LABELS, byName } from "@/lib/absensi/rekap";
import type { AbsensiMutation, MutationResult, PesertaFields } from "@/lib/absensi/use-absensi";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { FormError } from "@/components/inventaris-ftk/shared";
import type { AbsensiAdminData, AbsensiKategori, AbsensiPeserta } from "@/types/absensi";

type KategoriFilter = AbsensiKategori | "semua";

interface PesertaSectionProps {
  data: AbsensiAdminData;
  busy: boolean;
  mutate: (mutation: AbsensiMutation) => Promise<MutationResult>;
}

/** Link dibentuk saat dipakai, karena origin hanya ada di browser. */
const absenUrl = (peserta: AbsensiPeserta) => `${window.location.origin}/absen/${peserta.link_token}`;

const whatsAppHref = (peserta: AbsensiPeserta) => {
  const text =
    `Assalamu'alaikum ${peserta.full_name}, berikut link absen pribadi Anda (Daftar Hadir FTK UIMSYA): ` +
    `${absenUrl(peserta)}\n\nSimpan link ini dan jangan dibagikan ke orang lain.`;
  return `https://wa.me/${toWhatsAppNumber(peserta.phone) ?? ""}?text=${encodeURIComponent(text)}`;
};

const EMPTY_FIELDS: PesertaFields = { full_name: "", nipy: "", jabatan: "", kategori: "staf", phone: "" };

function PesertaFormModal({
  peserta,
  isOpen,
  busy,
  mutate,
  onClose,
}: {
  peserta: AbsensiPeserta | null;
  isOpen: boolean;
  busy: boolean;
  mutate: PesertaSectionProps["mutate"];
  onClose: () => void;
}) {
  const [fields, setFields] = useState<PesertaFields>(EMPTY_FIELDS);
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setError("");
    setIsActive(peserta?.is_active ?? true);
    setFields(
      peserta
        ? {
            full_name: peserta.full_name,
            nipy: peserta.nipy ?? "",
            jabatan: peserta.jabatan,
            kategori: peserta.kategori,
            phone: peserta.phone ?? "",
          }
        : EMPTY_FIELDS
    );
  }, [isOpen, peserta]);

  const set = <K extends keyof PesertaFields>(key: K, value: PesertaFields[K]) => setFields((f) => ({ ...f, [key]: value }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    const result = peserta
      ? await mutate({ action: "update_peserta", id: peserta.id, is_active: isActive, ...fields })
      : await mutate({ action: "add_peserta", ...fields });
    if (result.ok) onClose();
    else setError(result.error);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={peserta ? "Ubah Peserta" : "Tambah Peserta"}
      description="Link absen pribadi dibuat otomatis setelah peserta disimpan."
    >
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <Input label="Nama Lengkap" value={fields.full_name} onChange={(e) => set("full_name", e.target.value)} required maxLength={150} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="NIPY"
            inputMode="numeric"
            value={fields.nipy}
            onChange={(e) => set("nipy", e.target.value)}
            hint="Angka saja, boleh kosong"
            maxLength={30}
          />
          <Select
            label="Kategori"
            value={fields.kategori}
            onChange={(e) => set("kategori", e.target.value === "dosen" ? "dosen" : "staf")}
            options={[
              { value: "staf", label: "Staf" },
              { value: "dosen", label: "Dosen" },
            ]}
          />
        </div>
        <Input
          label="Jabatan"
          value={fields.jabatan}
          onChange={(e) => set("jabatan", e.target.value)}
          hint={`Kosongkan untuk "${fields.kategori === "dosen" ? "Dosen FTK" : "Staf FTK"}"`}
          maxLength={120}
        />
        <Input
          label="Nomor WhatsApp"
          type="tel"
          value={fields.phone}
          onChange={(e) => set("phone", e.target.value)}
          hint="Untuk tombol Kirim via WhatsApp, contoh 0812xxxx"
          maxLength={40}
        />
        {peserta ? (
          <label className="flex items-center gap-3 min-h-[44px] text-sm text-slate-900 dark:text-slate-100">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-5 h-5 accent-campus-navy dark:accent-sky-400"
            />
            Aktif (nonaktif menutup link absennya)
          </label>
        ) : null}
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

function QrModal({ peserta, onClose }: { peserta: AbsensiPeserta | null; onClose: () => void }) {
  const [qr, setQr] = useState("");
  useEffect(() => {
    setQr("");
    if (!peserta) return;
    let cancelled = false;
    void generateQrDataUrl(absenUrl(peserta)).then((url) => {
      if (!cancelled) setQr(url);
    });
    return () => {
      cancelled = true;
    };
  }, [peserta]);

  return (
    <Modal isOpen={Boolean(peserta)} onClose={onClose} title="QR Link Absen" description={peserta?.full_name}>
      <div className="flex flex-col items-center gap-3">
        {qr ? (
          // eslint-disable-next-line @next/next/no-img-element -- data URL hasil generate lokal
          <img src={qr} alt={`QR link absen ${peserta?.full_name ?? ""}`} className="w-56 h-56 rounded-lg bg-white p-2" />
        ) : (
          <div className="w-56 h-56 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" aria-hidden="true" />
        )}
        <p className="text-xs text-center text-slate-600 dark:text-slate-400">
          QR ini sama dengan link pribadi. Berikan hanya kepada pemiliknya untuk disimpan di ponsel.
        </p>
        {qr && peserta ? (
          <a
            href={qr}
            download={`qr-absen-${peserta.full_name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.png`}
            className="min-h-[44px] inline-flex items-center px-4 rounded-lg text-sm font-semibold text-campus-navy dark:text-sky-300 hover:underline"
          >
            Unduh PNG
          </a>
        ) : null}
      </div>
    </Modal>
  );
}

export function PesertaSection({ data, busy, mutate }: PesertaSectionProps) {
  const { notify } = useSarpras();
  const [kategori, setKategori] = useState<KategoriFilter>("semua");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<AbsensiPeserta | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [qrFor, setQrFor] = useState<AbsensiPeserta | null>(null);
  const [rotateFor, setRotateFor] = useState<AbsensiPeserta | null>(null);
  const [error, setError] = useState("");

  const sorted = useMemo(() => [...data.peserta].sort(byName), [data.peserta]);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sorted.filter(
      (p) =>
        (kategori === "semua" || p.kategori === kategori) &&
        (!q || p.full_name.toLowerCase().includes(q) || (p.nipy ?? "").includes(q))
    );
  }, [kategori, query, sorted]);
  const count = (k: AbsensiKategori) => sorted.filter((p) => p.kategori === k).length;

  const run = async (mutation: AbsensiMutation) => {
    setError("");
    const result = await mutate(mutation);
    if (!result.ok) setError(result.error);
    return result.ok;
  };

  const copyLink = async (peserta: AbsensiPeserta) => {
    try {
      await navigator.clipboard.writeText(absenUrl(peserta));
      notify("success", "Absensi", `Link absen ${peserta.full_name} disalin.`);
    } catch {
      notify("error", "Absensi", "Browser menolak menyalin. Gunakan tombol QR atau WhatsApp.");
    }
  };

  const openForm = (peserta: AbsensiPeserta | null) => {
    setEditing(peserta);
    setFormOpen(true);
  };

  const columns: DataTableColumn<AbsensiPeserta>[] = [
    {
      key: "nama",
      header: "Nama",
      render: (p) => (
        <div>
          <p className="font-semibold text-slate-900 dark:text-slate-100">{p.full_name}</p>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {p.nipy ? <span className="font-mono">{p.nipy} · </span> : null}
            {p.jabatan}
          </p>
        </div>
      ),
    },
    { key: "kategori", header: "Kategori", render: (p) => <Badge tone="info">{KATEGORI_LABELS[p.kategori]}</Badge> },
    {
      key: "status",
      header: "Status",
      render: (p) => (p.is_active ? <Badge tone="success">Aktif</Badge> : <Badge tone="neutral">Nonaktif</Badge>),
    },
    {
      key: "link",
      header: "Link Absen",
      render: (p) =>
        p.is_active ? (
          <div className="flex flex-wrap gap-1.5">
            <Button type="button" size="sm" variant="outline" onClick={() => void copyLink(p)} aria-label={`Salin link ${p.full_name}`}>
              <Copy className="w-4 h-4" aria-hidden="true" />
              Salin
            </Button>
            <a
              href={whatsAppHref(p)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Kirim link ${p.full_name} via WhatsApp`}
              className="min-h-[44px] inline-flex items-center gap-2 px-3 rounded-lg text-xs font-semibold border border-slate-400 dark:border-slate-600 text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              WhatsApp
            </a>
            <Button type="button" size="sm" variant="outline" onClick={() => setQrFor(p)} aria-label={`QR link ${p.full_name}`}>
              <QrCode className="w-4 h-4" aria-hidden="true" />
              QR
            </Button>
          </div>
        ) : (
          <span className="text-xs text-slate-600 dark:text-slate-400">Link ditutup</span>
        ),
    },
    {
      key: "aksi",
      header: "Aksi",
      render: (p) => (
        <div className="flex flex-wrap gap-1.5">
          <Button type="button" size="sm" variant="ghost" onClick={() => openForm(p)} aria-label={`Ubah ${p.full_name}`}>
            <Pencil className="w-4 h-4" aria-hidden="true" />
            Ubah
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setRotateFor(p)} aria-label={`Ganti link ${p.full_name}`}>
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Ganti Link
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => openForm(null)}>
          <UserPlus className="w-4 h-4" aria-hidden="true" />
          Tambah Peserta
        </Button>
        <Button type="button" variant="outline" onClick={() => void run({ action: "sync_dosen" })} disabled={busy}>
          <Users className="w-4 h-4" aria-hidden="true" />
          Sinkronkan Dosen Aktif
        </Button>
      </div>
      <FormError message={error} />
      <div className="flex flex-col sm:flex-row sm:items-end gap-3">
        <SegmentedTabs<KategoriFilter>
          ariaLabel="Filter kategori"
          activeId={kategori}
          onChange={setKategori}
          tabs={[
            { id: "semua", label: "Semua", count: sorted.length },
            { id: "dosen", label: "Dosen", count: count("dosen") },
            { id: "staf", label: "Staf", count: count("staf") },
          ]}
        />
        <div className="sm:w-72">
          <Input label="Cari nama atau NIPY" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>
      <DataTable
        columns={columns}
        data={rows}
        rowKey={(p) => p.id}
        emptyTitle="Belum ada peserta"
        emptyDescription="Sinkronkan dosen aktif atau tambahkan staf."
      />

      <PesertaFormModal peserta={editing} isOpen={formOpen} busy={busy} mutate={mutate} onClose={() => setFormOpen(false)} />
      <QrModal peserta={qrFor} onClose={() => setQrFor(null)} />
      <Modal
        isOpen={Boolean(rotateFor)}
        onClose={() => setRotateFor(null)}
        title="Ganti Link Absen?"
        description={rotateFor?.full_name}
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700 dark:text-slate-300">
            Link lama langsung tidak bisa dipakai. Kirim link baru ke pemiliknya setelah ini. Riwayat absen tidak berubah.
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRotateFor(null)}>
              Batal
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={busy}
              onClick={() => {
                if (!rotateFor) return;
                void run({ action: "rotate_link", id: rotateFor.id }).then(() => setRotateFor(null));
              }}
            >
              Ganti Link
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
