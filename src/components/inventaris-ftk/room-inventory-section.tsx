"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Edit3, Plus, Trash2 } from "lucide-react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import type { InventarisMutation, MutationResult } from "@/lib/inventaris-ftk/use-inventaris-ftk";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { FormError, SectionCard, TextArea } from "@/components/inventaris-ftk/shared";
import type { InventarisFtkData } from "@/types/inventaris-ftk";
import type { Room } from "@/types/sarpras";

interface SectionProps {
  data: InventarisFtkData;
  busy: boolean;
  mutate: (mutation: InventarisMutation) => Promise<MutationResult>;
}

interface ItemColumn {
  key: string;
  name: string;
  unit: string;
}

interface RoomRow {
  room: Room;
  quantities: Map<string, number>;
  total: number;
  note: string;
}

interface ExtraItem {
  name: string;
  unit: string;
  qty: string;
}

const byCode = (a: Room, b: Room) => a.code.localeCompare(b.code, "id", { numeric: true });

export function RoomInventorySection({ data, busy, mutate }: SectionProps) {
  const { rooms } = useSarpras();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<{ roomId: string } | null>(null);

  const items = useMemo<ItemColumn[]>(() => {
    const map = new Map<string, ItemColumn>();
    for (const c of data.counts) {
      const key = c.item_name.toLowerCase();
      if (!map.has(key)) map.set(key, { key, name: c.item_name, unit: c.unit });
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "id"));
  }, [data.counts]);

  const rows = useMemo<RoomRow[]>(() => {
    const byRoom = new Map<string, RoomRow>();
    const roomById = new Map(rooms.map((r) => [r.id, r]));
    const ensure = (roomId: string) => {
      const room = roomById.get(roomId);
      if (!room) return null;
      const row = byRoom.get(roomId) ?? { room, quantities: new Map<string, number>(), total: 0, note: "" };
      byRoom.set(roomId, row);
      return row;
    };
    for (const c of data.counts) {
      const row = ensure(c.room_id);
      if (!row) continue;
      row.quantities.set(c.item_name.toLowerCase(), c.quantity);
      row.total += c.quantity;
    }
    for (const n of data.notes) {
      const row = ensure(n.room_id);
      if (row) row.note = n.note;
    }
    return [...byRoom.values()].sort((a, b) => byCode(a.room, b.room));
  }, [data.counts, data.notes, rooms]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((r) => `${r.room.code} ${r.room.name} ${r.note}`.toLowerCase().includes(term));
  }, [rows, search]);

  const columns: DataTableColumn<RoomRow>[] = [
    {
      key: "room",
      header: "Ruang",
      render: (r) => (
        <span className="block min-w-[7rem]">
          <span className="block font-mono font-semibold">{r.room.code}</span>
          <span className="block text-xs text-slate-600 dark:text-slate-400">{r.room.name}</span>
        </span>
      ),
    },
    ...items.map<DataTableColumn<RoomRow>>((item) => ({
      key: `item-${item.key}`,
      header: item.name,
      render: (r) => <span className="font-mono">{r.quantities.get(item.key) ?? "–"}</span>,
    })),
    { key: "total", header: "Total Unit", render: (r) => <span className="font-mono font-semibold">{r.total}</span> },
    {
      key: "note",
      header: "Catatan",
      render: (r) => <span className="block max-w-[16rem] text-xs text-slate-700 dark:text-slate-300">{r.note || "–"}</span>,
    },
    {
      key: "actions",
      header: "Aksi",
      render: (r) => (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={`Ubah inventaris ${r.room.code}`}
          onClick={(e) => {
            e.stopPropagation();
            setEditing({ roomId: r.room.id });
          }}
        >
          <Edit3 className="w-4 h-4" aria-hidden="true" />
        </Button>
      ),
    },
  ];

  return (
    <SectionCard
      title={`Matriks Barang per Ruang (${rows.length} ruang)`}
      actions={
        <>
          <div className="w-56">
            <Input
              aria-label="Cari ruang"
              placeholder="Cari kode ruang / catatan"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Button type="button" size="sm" onClick={() => setEditing({ roomId: "" })}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            Isi Ruang
          </Button>
        </>
      }
    >
      <DataTable
        columns={columns}
        data={filtered}
        rowKey={(r) => r.room.id}
        onRowClick={(r) => setEditing({ roomId: r.room.id })}
        emptyTitle="Belum ada data ruang kelas"
        emptyDescription="Impor berkas Inventaris FTK atau klik Isi Ruang untuk mencatat jumlah barang."
      />
      <RoomInventoryModal
        key={editing?.roomId ?? "closed"}
        isOpen={editing !== null}
        initialRoomId={editing?.roomId ?? ""}
        rooms={rooms}
        items={items}
        rows={rows}
        busy={busy}
        onClose={() => setEditing(null)}
        mutate={mutate}
      />
    </SectionCard>
  );
}

function RoomInventoryModal({
  isOpen,
  initialRoomId,
  rooms,
  items,
  rows,
  busy,
  onClose,
  mutate,
}: {
  isOpen: boolean;
  initialRoomId: string;
  rooms: Room[];
  items: ItemColumn[];
  rows: RoomRow[];
  busy: boolean;
  onClose: () => void;
  mutate: SectionProps["mutate"];
}) {
  const [roomId, setRoomId] = useState(initialRoomId);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [extras, setExtras] = useState<ExtraItem[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  // Isi ulang form setiap kali ruang dipilih, dari data yang sudah tersimpan.
  useEffect(() => {
    const row = rows.find((r) => r.room.id === roomId);
    setQuantities(Object.fromEntries(items.map((i) => [i.key, String(row?.quantities.get(i.key) ?? "")])));
    setNote(row?.note ?? "");
    setExtras([]);
    setError("");
  }, [items, roomId, rows]);

  const roomOptions = useMemo(
    () => [...rooms].sort(byCode).map((r) => ({ value: r.id, label: `${r.code} — ${r.name}` })),
    [rooms]
  );

  const save = async () => {
    if (!roomId) {
      setError("Pilih ruangan terlebih dahulu.");
      return;
    }
    const counts = [
      ...items.map((i) => ({ item_name: i.name, unit: i.unit, quantity: quantities[i.key]?.trim() || null })),
      ...extras
        .filter((x) => x.name.trim())
        .map((x) => ({ item_name: x.name, unit: x.unit || "Unit", quantity: x.qty.trim() || null })),
    ];
    const result = await mutate({ action: "save_room_inventory", data: { room_id: roomId, counts, note } });
    if (result.ok) onClose();
    else setError(result.error);
  };

  const room = rooms.find((r) => r.id === roomId);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={room ? `Inventaris Ruang ${room.code}` : "Isi Inventaris Ruang"}
      description="Kosongkan jumlah untuk menghapus barang dari ruang ini."
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        {initialRoomId ? null : (
          <Select
            label="Ruangan *"
            value={roomId}
            onChange={(e) => setRoomId(e.target.value)}
            options={roomOptions}
            placeholder="Pilih ruangan dari Data Master"
            searchable
          />
        )}

        {roomId ? (
          <>
            {items.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {items.map((item) => (
                  <Input
                    key={item.key}
                    label={`${item.name} (${item.unit})`}
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    value={quantities[item.key] ?? ""}
                    onChange={(e) => setQuantities((prev) => ({ ...prev, [item.key]: e.target.value }))}
                  />
                ))}
              </div>
            ) : null}

            <div className="space-y-2">
              {extras.map((extra, index) => (
                <div key={index} className="grid grid-cols-[1fr_6rem_6rem_auto] gap-2 items-end">
                  <Input
                    label="Barang baru"
                    value={extra.name}
                    onChange={(e) => setExtras((prev) => prev.map((x, i) => (i === index ? { ...x, name: e.target.value } : x)))}
                  />
                  <Input
                    label="Satuan"
                    value={extra.unit}
                    onChange={(e) => setExtras((prev) => prev.map((x, i) => (i === index ? { ...x, unit: e.target.value } : x)))}
                  />
                  <Input
                    label="Jumlah"
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    value={extra.qty}
                    onChange={(e) => setExtras((prev) => prev.map((x, i) => (i === index ? { ...x, qty: e.target.value } : x)))}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label="Hapus baris barang baru"
                    onClick={() => setExtras((prev) => prev.filter((_, i) => i !== index))}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setExtras((prev) => [...prev, { name: "", unit: "Unit", qty: "" }])}
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Tambah Jenis Barang
              </Button>
            </div>

            <TextArea id="room-note" label="Catatan kondisi ruang" value={note} onChange={setNote} maxLength={1000} />
          </>
        ) : null}

        <FormError message={error} />

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <Button type="button" variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button type="button" disabled={busy || !roomId} onClick={() => void save()}>
            Simpan
          </Button>
        </div>
      </div>
    </Modal>
  );
}
