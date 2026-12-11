"use client";

import React, { useMemo, useState } from "react";
import { Edit3, Plus, Trash2 } from "lucide-react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import type { InventarisMutation, MutationResult } from "@/lib/inventaris-ftk/use-inventaris-ftk";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import {
  ConditionCells,
  FormError,
  SectionCard,
  TextArea,
  formatCheckedOn,
  todayJakarta,
} from "@/components/inventaris-ftk/shared";
import type { InventarisFtkData, RoomConditionLog } from "@/types/inventaris-ftk";

interface SectionProps {
  data: InventarisFtkData;
  busy: boolean;
  mutate: (mutation: InventarisMutation) => Promise<MutationResult>;
}

const FOLLOW_UP_OPTIONS = ["Perlu Perbaikan", "Perlu Penggantian", "Pengadaan Baru", "Sudah Ditangani", "Dipantau"];

interface LogForm {
  room_id: string;
  item_name: string;
  good_qty: string;
  minor_damage_qty: string;
  major_damage_qty: string;
  description: string;
  follow_up: string;
  checked_on: string;
}

const toForm = (log: RoomConditionLog | null): LogForm => ({
  room_id: log?.room_id ?? "",
  item_name: log?.item_name ?? "",
  good_qty: String(log?.good_qty ?? 0),
  minor_damage_qty: String(log?.minor_damage_qty ?? 0),
  major_damage_qty: String(log?.major_damage_qty ?? 0),
  description: log?.description ?? "",
  follow_up: log?.follow_up ?? "",
  checked_on: log?.checked_on ?? todayJakarta(),
});

export function ConditionLogSection({ data, busy, mutate }: SectionProps) {
  const { rooms } = useSarpras();
  const [roomFilter, setRoomFilter] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<RoomConditionLog | "new" | null>(null);
  const [deleting, setDeleting] = useState<RoomConditionLog | null>(null);
  const [deleteError, setDeleteError] = useState("");

  const roomCode = useMemo(() => new Map(rooms.map((r) => [r.id, r.code])), [rooms]);
  const roomOptions = useMemo(
    () =>
      [...rooms]
        .sort((a, b) => a.code.localeCompare(b.code, "id", { numeric: true }))
        .map((r) => ({ value: r.id, label: `${r.code} — ${r.name}` })),
    [rooms]
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return data.logs.filter(
      (l) =>
        (!roomFilter || l.room_id === roomFilter) &&
        (!term || `${l.item_name} ${l.description ?? ""} ${l.follow_up ?? ""}`.toLowerCase().includes(term))
    );
  }, [data.logs, roomFilter, search]);

  const columns: DataTableColumn<RoomConditionLog>[] = [
    { key: "date", header: "Tanggal Cek", render: (l) => formatCheckedOn(l.checked_on) },
    { key: "room", header: "Ruang", render: (l) => <span className="font-mono font-semibold">{roomCode.get(l.room_id) ?? "?"}</span> },
    { key: "item", header: "Barang", render: (l) => l.item_name },
    { key: "condition", header: "Kondisi", render: (l) => <ConditionCells item={l} /> },
    {
      key: "desc",
      header: "Keterangan",
      render: (l) => <span className="block max-w-[18rem] text-xs">{l.description || "–"}</span>,
    },
    { key: "follow", header: "Tindak Lanjut", render: (l) => l.follow_up || "–" },
    {
      key: "actions",
      header: "Aksi",
      render: (l) => (
        <span className="inline-flex">
          <Button type="button" variant="ghost" size="sm" aria-label="Ubah log" onClick={(e) => { e.stopPropagation(); setEditing(l); }}>
            <Edit3 className="w-4 h-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Hapus log"
            onClick={(e) => {
              e.stopPropagation();
              setDeleteError("");
              setDeleting(l);
            }}
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </Button>
        </span>
      ),
    },
  ];

  return (
    <SectionCard
      title={`Log Temuan Kondisi (${filtered.length})`}
      actions={
        <>
          <div className="w-48">
            <Select
              aria-label="Filter ruang"
              value={roomFilter}
              onChange={(e) => setRoomFilter(e.target.value)}
              options={[{ value: "", label: "Semua ruang" }, ...roomOptions]}
            />
          </div>
          <div className="w-52">
            <Input aria-label="Cari log" placeholder="Cari barang / keterangan" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Button type="button" size="sm" onClick={() => setEditing("new")}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            Tambah Log
          </Button>
        </>
      }
    >
      <DataTable
        columns={columns}
        data={filtered}
        rowKey={(l) => l.id}
        onRowClick={(l) => setEditing(l)}
        emptyTitle="Belum ada log kondisi"
        emptyDescription="Catat temuan kerusakan barang di ruang kelas dengan tombol Tambah Log."
      />

      <LogFormModal
        key={editing === null ? "closed" : editing === "new" ? "new" : editing.id}
        log={editing === "new" ? null : editing}
        isOpen={editing !== null}
        roomOptions={roomOptions}
        busy={busy}
        onClose={() => setEditing(null)}
        mutate={mutate}
      />

      <ConfirmDeleteModal
        isOpen={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Hapus Log Kondisi"
        targetName={deleting ? `${roomCode.get(deleting.room_id) ?? "?"} · ${deleting.item_name} · ${formatCheckedOn(deleting.checked_on)}` : ""}
        isSubmitting={busy}
        errorMessage={deleteError}
        onConfirm={async () => {
          if (!deleting) return;
          const result = await mutate({ action: "delete_condition_log", id: deleting.id });
          if (result.ok) setDeleting(null);
          else setDeleteError(result.error);
        }}
      />
    </SectionCard>
  );
}

function LogFormModal({
  log,
  isOpen,
  roomOptions,
  busy,
  onClose,
  mutate,
}: {
  log: RoomConditionLog | null;
  isOpen: boolean;
  roomOptions: { value: string; label: string }[];
  busy: boolean;
  onClose: () => void;
  mutate: SectionProps["mutate"];
}) {
  const [form, setForm] = useState<LogForm>(() => toForm(log));
  const [error, setError] = useState("");
  const set = (field: keyof LogForm) => (value: string) => setForm((prev) => ({ ...prev, [field]: value }));

  const save = async () => {
    const result = await mutate({ action: "save_condition_log", id: log?.id, data: form });
    if (result.ok) onClose();
    else setError(result.error);
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={log ? "Ubah Log Kondisi" : "Tambah Log Kondisi"} maxWidthClass="max-w-2xl">
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Ruangan *"
            value={form.room_id}
            onChange={(e) => set("room_id")(e.target.value)}
            options={roomOptions}
            placeholder="Pilih ruangan"
          />
          <Input label="Nama Barang *" value={form.item_name} maxLength={120} onChange={(e) => set("item_name")(e.target.value)} />
          <Input label="Tanggal Cek *" type="date" value={form.checked_on} onChange={(e) => set("checked_on")(e.target.value)} />
          <Select
            label="Tindak Lanjut"
            value={form.follow_up}
            onChange={(e) => set("follow_up")(e.target.value)}
            options={FOLLOW_UP_OPTIONS.map((o) => ({ value: o, label: o }))}
            placeholder="Pilih atau ketik"
            allowCustomValue
          />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Input label="Baik" type="number" min={0} inputMode="numeric" value={form.good_qty} onChange={(e) => set("good_qty")(e.target.value)} />
          <Input label="Rusak Ringan" type="number" min={0} inputMode="numeric" value={form.minor_damage_qty} onChange={(e) => set("minor_damage_qty")(e.target.value)} />
          <Input label="Rusak Berat" type="number" min={0} inputMode="numeric" value={form.major_damage_qty} onChange={(e) => set("major_damage_qty")(e.target.value)} />
        </div>
        <TextArea id="log-description" label="Keterangan / Detail Kerusakan" value={form.description} onChange={set("description")} maxLength={500} />
        <FormError message={error} />
        <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <Button type="button" variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button type="button" disabled={busy} onClick={() => void save()}>
            Simpan
          </Button>
        </div>
      </div>
    </Modal>
  );
}
