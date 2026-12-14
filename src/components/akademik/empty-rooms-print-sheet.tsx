"use client";

import React from "react";
import { PrintSheet } from "@/components/akademik/print-sheet";
import type { RoomAvailability } from "@/lib/akademik/room-availability";
import { formatTimeRange } from "@/lib/akademik/schedule";

interface EmptyRoomsPrintSheetProps {
  availability: RoomAvailability[];
  buildingName: (id: string) => string;
  period: string;
  scope: string;
}

const CELL = "border border-black px-1.5 py-1 align-top text-left";
const STATE_LABELS: Record<RoomAvailability["state"], string> = {
  kosong: "Kosong",
  dipakai: "Dipakai kuliah",
  perbaikan: "Perbaikan",
};

function describe({ state, usedBy, nextUse, bookings }: RoomAvailability): string[] {
  const notes =
    state === "kosong"
      ? [nextUse ? `Kosong sampai ${nextUse.schedule.start_time}, lalu ${nextUse.classLabel}` : "Kosong sampai akhir hari"]
      : state === "dipakai"
        ? usedBy.map(
            (r) => `${r.classLabel} • ${r.courseLabel} (${formatTimeRange(r.schedule.start_time, r.schedule.end_time)})`
          )
        : ["Tidak bisa dipakai"];
  return [
    ...notes,
    ...bookings.map((b) => `Dipinjam ${b.borrower_name}, ${formatTimeRange(b.start_time, b.end_time)} (${b.status})`),
  ];
}

export function EmptyRoomsPrintSheet({ availability, buildingName, period, scope }: EmptyRoomsPrintSheetProps) {
  const sorted = [...availability].sort(
    (a, b) =>
      buildingName(a.room.building_id).localeCompare(buildingName(b.room.building_id)) ||
      a.room.code.localeCompare(b.room.code, "id", { numeric: true })
  );
  const freeCount = availability.filter((a) => a.state === "kosong").length;

  return (
    <PrintSheet title="Ruang Kosong" period={period} scope={scope}>
      <p className="mb-2 font-semibold">
        {freeCount} dari {availability.length} ruang kosong
      </p>
      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-gray-200">
            {["Kampus", "Ruang", "Kapasitas", "Status", "Keterangan"].map((h) => (
              <th key={h} className={`${CELL} font-bold`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((item) => (
            <tr key={item.room.id} className="break-inside-avoid">
              <td className={CELL}>{buildingName(item.room.building_id)}</td>
              <td className={CELL}>
                <span className="font-mono font-semibold">{item.room.code}</span> {item.room.name}
              </td>
              <td className={CELL}>{item.room.capacity}</td>
              <td className={`${CELL} whitespace-nowrap`}>{STATE_LABELS[item.state]}</td>
              <td className={CELL}>
                {describe(item).map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </PrintSheet>
  );
}
