"use client";

import React, { useMemo } from "react";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { SectionCard, StatCard } from "@/components/inventaris-ftk/shared";
import { totalUnits } from "@/lib/inventaris-ftk/normalize";
import type { InventarisFtkData } from "@/types/inventaris-ftk";

interface ItemRecap {
  name: string;
  unit: string;
  total: number;
  rooms: number;
}

const percent = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "0%");

export function RekapSection({ data }: { data: InventarisFtkData }) {
  const recap = useMemo(() => {
    const items = new Map<string, ItemRecap>();
    for (const c of data.counts) {
      const key = c.item_name.toLowerCase();
      const entry = items.get(key) ?? { name: c.item_name, unit: c.unit, total: 0, rooms: 0 };
      entry.total += c.quantity;
      if (c.quantity > 0) entry.rooms += 1;
      items.set(key, entry);
    }
    const office = data.officeItems.reduce(
      (acc, o) => ({
        good: acc.good + o.good_qty,
        minor: acc.minor + o.minor_damage_qty,
        major: acc.major + o.major_damage_qty,
      }),
      { good: 0, minor: 0, major: 0 }
    );
    return {
      items: [...items.values()].sort((a, b) => b.total - a.total),
      roomCount: new Set(data.counts.map((c) => c.room_id)).size,
      roomUnits: data.counts.reduce((sum, c) => sum + c.quantity, 0),
      office,
      officeUnits: data.officeItems.reduce((sum, o) => sum + totalUnits(o), 0),
      damagedLogs: data.logs.filter((l) => l.minor_damage_qty + l.major_damage_qty > 0).length,
    };
  }, [data]);

  const columns: DataTableColumn<ItemRecap>[] = [
    { key: "name", header: "Nama Barang", render: (r) => <span className="font-medium">{r.name}</span> },
    { key: "unit", header: "Satuan", render: (r) => r.unit },
    { key: "total", header: "Total Unit", render: (r) => <span className="font-mono">{r.total}</span> },
    { key: "rooms", header: "Ruang Terisi", render: (r) => <span className="font-mono">{r.rooms} / {recap.roomCount}</span> },
    {
      key: "avg",
      header: "Rata-rata / Ruang",
      render: (r) => <span className="font-mono">{r.rooms > 0 ? (r.total / r.rooms).toFixed(1) : "-"}</span>,
    },
  ];

  const officeTotal = recap.office.good + recap.office.minor + recap.office.major;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatCard label="Ruang Kelas & Lab Terdata" value={recap.roomCount} hint="ruangan" />
        <StatCard label="Unit Barang di Ruang" value={recap.roomUnits} hint={`${recap.items.length} jenis barang`} />
        <StatCard label="Jenis Barang Kantor" value={data.officeItems.length} hint="jenis" />
        <StatCard label="Unit Barang Kantor" value={recap.officeUnits} hint="Baik + rusak ringan + rusak berat" />
        <StatCard label="Log Kondisi Kelas" value={data.logs.length} hint={`${recap.damagedLogs} berisi kerusakan`} />
      </div>

      <SectionCard title="Fasilitas Ruang Kelas per Jenis Barang">
        <DataTable
          columns={columns}
          data={recap.items}
          rowKey={(r) => r.name}
          emptyTitle="Belum ada data ruang kelas"
          emptyDescription="Impor berkas Inventaris FTK atau isi jumlah barang di menu Ruang Kelas."
        />
      </SectionCard>

      <SectionCard title="Kondisi Barang Kantor FTK">
        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          {[
            { label: "Baik", value: recap.office.good, tone: "text-emerald-800 dark:text-emerald-300" },
            { label: "Rusak Ringan", value: recap.office.minor, tone: "text-amber-800 dark:text-amber-300" },
            { label: "Rusak Berat", value: recap.office.major, tone: "text-red-800 dark:text-red-300" },
          ].map(({ label, value, tone }) => (
            <div key={label} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <dt className="text-xs text-slate-600 dark:text-slate-400">{label}</dt>
              <dd className={`mt-0.5 font-mono text-xl font-bold ${tone}`}>
                {value} <span className="text-xs font-medium">({percent(value, officeTotal)})</span>
              </dd>
            </div>
          ))}
        </dl>
      </SectionCard>
    </div>
  );
}
