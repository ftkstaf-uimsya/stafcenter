"use client";

import React, { useMemo, useState } from "react";
import { Edit3, Plus, Trash2 } from "lucide-react";
import type { InventarisMutation, MutationResult } from "@/lib/inventaris-ftk/use-inventaris-ftk";
import { totalUnits } from "@/lib/inventaris-ftk/normalize";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { ConditionCells, FormError, SectionCard, TextArea } from "@/components/inventaris-ftk/shared";
import type { InventarisFtkData, OfficeInventoryItem } from "@/types/inventaris-ftk";

interface SectionProps {
  data: InventarisFtkData;
  busy: boolean;
  mutate: (mutation: InventarisMutation) => Promise<MutationResult>;
}

interface OfficeForm {
  item_code: string;
  category: string;
  name: string;
  spec: string;
  location: string;
  unit: string;
  good_qty: string;
  minor_damage_qty: string;
  major_damage_qty: string;
  notes: string;
}

/** Kode berikutnya mengikuti pola FTK-KTR-NNN. */
function nextItemCode(items: OfficeInventoryItem[]): string {
  const max = items.reduce((acc, i) => {
    const match = i.item_code.match(/^FTK-KTR-(\d+)$/);
    return match ? Math.max(acc, Number(match[1])) : acc;
  }, 0);
  return `FTK-KTR-${String(max + 1).padStart(3, "0")}`;
}

const toForm = (item: OfficeInventoryItem | null, fallbackCode: string): OfficeForm => ({
  item_code: item?.item_code ?? fallbackCode,
  category: item?.category ?? "",
  name: item?.name ?? "",
  spec: item?.spec ?? "",
  location: item?.location ?? "",
  unit: item?.unit ?? "Unit",
  good_qty: String(item?.good_qty ?? 0),
  minor_damage_qty: String(item?.minor_damage_qty ?? 0),
  major_damage_qty: String(item?.major_damage_qty ?? 0),
  notes: item?.notes ?? "",
});

export function OfficeInventorySection({ data, busy, mutate }: SectionProps) {
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<OfficeInventoryItem | "new" | null>(null);
  const [deleting, setDeleting] = useState<OfficeInventoryItem | null>(null);
  const [deleteError, setDeleteError] = useState("");

  const categories = useMemo(
    () => [...new Set(data.officeItems.map((i) => i.category))].sort((a, b) => a.localeCompare(b, "id")),
    [data.officeItems]
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return data.officeItems.filter(
      (i) =>
        (!category || i.category === category) &&
        (!term || `${i.item_code} ${i.name} ${i.spec ?? ""} ${i.location ?? ""}`.toLowerCase().includes(term))
    );
  }, [category, data.officeItems, search]);

  const columns: DataTableColumn<OfficeInventoryItem>[] = [
    { key: "code", header: "Kode", render: (i) => <span className="font-mono text-xs">{i.item_code}</span> },
    { key: "category", header: "Kategori", render: (i) => i.category },
    {
      key: "name",
      header: "Nama Barang",
      render: (i) => (
        <span className="block min-w-[10rem]">
          <span className="block font-medium">{i.name}</span>
          {i.spec ? <span className="block text-xs text-slate-600 dark:text-slate-400">{i.spec}</span> : null}
        </span>
      ),
    },
    { key: "location", header: "Lokasi", render: (i) => i.location || "–" },
    { key: "total", header: "Total", render: (i) => <span className="font-mono">{totalUnits(i)} {i.unit}</span> },
    { key: "condition", header: "Kondisi", render: (i) => <ConditionCells item={i} /> },
    { key: "notes", header: "Keterangan", render: (i) => <span className="block max-w-[14rem] text-xs">{i.notes || "–"}</span> },
    {
      key: "actions",
      header: "Aksi",
      render: (i) => (
        <span className="inline-flex">
          <Button type="button" variant="ghost" size="sm" aria-label={`Ubah ${i.name}`} onClick={(e) => { e.stopPropagation(); setEditing(i); }}>
            <Edit3 className="w-4 h-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Hapus ${i.name}`}
            onClick={(e) => {
              e.stopPropagation();
              setDeleteError("");
              setDeleting(i);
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
      title={`Barang Kantor FTK (${filtered.length})`}
      actions={
        <>
          <div className="w-52">
            <Select
              aria-label="Filter kategori"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={[{ value: "", label: "Semua kategori" }, ...categories.map((c) => ({ value: c, label: c }))]}
            />
          </div>
          <div className="w-52">
            <Input aria-label="Cari barang" placeholder="Cari kode / nama / lokasi" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Button type="button" size="sm" onClick={() => setEditing("new")}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            Tambah Barang
          </Button>
        </>
      }
    >
      <DataTable
        columns={columns}
        data={filtered}
        rowKey={(i) => i.id}
        onRowClick={(i) => setEditing(i)}
        emptyTitle="Belum ada barang kantor"
        emptyDescription="Impor berkas Inventaris FTK atau tambahkan barang kantor satu per satu."
      />

      <OfficeFormModal
        key={editing === null ? "closed" : editing === "new" ? "new" : editing.id}
        item={editing === "new" ? null : editing}
        nextCode={nextItemCode(data.officeItems)}
        categories={categories}
        isOpen={editing !== null}
        busy={busy}
        onClose={() => setEditing(null)}
        mutate={mutate}
      />

      <ConfirmDeleteModal
        isOpen={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Hapus Barang Kantor"
        targetName={deleting ? `${deleting.item_code} · ${deleting.name}` : ""}
        isSubmitting={busy}
        errorMessage={deleteError}
        onConfirm={async () => {
          if (!deleting) return;
          const result = await mutate({ action: "delete_office_item", id: deleting.id });
          if (result.ok) setDeleting(null);
          else setDeleteError(result.error);
        }}
      />
    </SectionCard>
  );
}

function OfficeFormModal({
  item,
  nextCode,
  categories,
  isOpen,
  busy,
  onClose,
  mutate,
}: {
  item: OfficeInventoryItem | null;
  nextCode: string;
  categories: string[];
  isOpen: boolean;
  busy: boolean;
  onClose: () => void;
  mutate: SectionProps["mutate"];
}) {
  const [form, setForm] = useState<OfficeForm>(() => toForm(item, nextCode));
  const [error, setError] = useState("");
  const set = (field: keyof OfficeForm) => (value: string) => setForm((prev) => ({ ...prev, [field]: value }));

  const save = async () => {
    const result = await mutate({ action: "save_office_item", id: item?.id, data: form });
    if (result.ok) onClose();
    else setError(result.error);
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={item ? `Ubah ${item.item_code}` : "Tambah Barang Kantor"} maxWidthClass="max-w-2xl">
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input label="Kode Barang *" value={form.item_code} maxLength={30} onChange={(e) => set("item_code")(e.target.value)} />
          <Select
            label="Kategori"
            value={form.category}
            onChange={(e) => set("category")(e.target.value)}
            options={categories.map((c) => ({ value: c, label: c }))}
            placeholder="Pilih atau ketik kategori"
            allowCustomValue
          />
          <Input label="Nama Barang *" value={form.name} maxLength={150} onChange={(e) => set("name")(e.target.value)} />
          <Input label="Merk / Spesifikasi" value={form.spec} maxLength={150} onChange={(e) => set("spec")(e.target.value)} />
          <Input label="Sub-Ruang / Lokasi" value={form.location} maxLength={120} onChange={(e) => set("location")(e.target.value)} />
          <Input label="Satuan" value={form.unit} maxLength={20} onChange={(e) => set("unit")(e.target.value)} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Input label="Baik" type="number" min={0} inputMode="numeric" value={form.good_qty} onChange={(e) => set("good_qty")(e.target.value)} />
          <Input label="Rusak Ringan" type="number" min={0} inputMode="numeric" value={form.minor_damage_qty} onChange={(e) => set("minor_damage_qty")(e.target.value)} />
          <Input label="Rusak Berat" type="number" min={0} inputMode="numeric" value={form.major_damage_qty} onChange={(e) => set("major_damage_qty")(e.target.value)} />
        </div>
        <TextArea id="office-notes" label="Keterangan" value={form.notes} onChange={set("notes")} maxLength={500} />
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
