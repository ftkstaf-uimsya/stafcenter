"use client";

import React, { useMemo, useState } from "react";
import { DoorOpen, FileDown } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Drawer } from "@/components/ui/drawer";
import {
  addMinutesToTime,
  CONDITIONAL_CLASS_LABEL,
  DAY_LABELS,
  formatPeriodLabel,
  formatTimeRange,
  getCurrentPeriodKey,
  getJakartaDateString,
  getJakartaDayAndTime,
} from "@/lib/akademik/schedule";
import {
  computeRoomAvailability,
  dayOfWeekFromDate,
  TEACHING_ROOM_CATEGORIES,
  type RoomAvailability,
  type TimeWindow,
} from "@/lib/akademik/room-availability";
import type { ScheduleRow } from "@/lib/akademik/rows";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import { buildPrintFileName, describePrintScope, JADWAL_PRINT_BODY_CLASS } from "@/lib/akademik/print";
import { printWithBodyClass } from "@/lib/print/print-with-body-class";
import { EmptyRoomsPrintSheet } from "@/components/akademik/empty-rooms-print-sheet";

const FIRST_LECTURE_START = "08:00";
const SLOT_MINUTES = 40;

/** Sebelum jam kuliah pertama, bawaan diarahkan ke slot pertama agar hasilnya bermakna. */
function defaultWindow(): TimeWindow {
  const { time } = getJakartaDayAndTime();
  const start = time < FIRST_LECTURE_START ? FIRST_LECTURE_START : time;
  return { date: getJakartaDateString(), start, end: addMinutesToTime(start, SLOT_MINUTES) };
}

interface EmptyRoomsPanelProps {
  period: string;
  rows: ScheduleRow[];
}

export function EmptyRoomsPanel({ period, rows }: EmptyRoomsPanelProps) {
  const { rooms, buildings, bookings } = useSarpras();
  const [slot, setSlot] = useState<TimeWindow>(defaultWindow);
  const [buildingFilter, setBuildingFilter] = useState("ALL");
  const [includeAula, setIncludeAula] = useState(false);
  const [selected, setSelected] = useState<RoomAvailability | null>(null);

  const validSlot = Boolean(slot.date) && slot.start < slot.end;
  const datePeriod = slot.date ? getCurrentPeriodKey(new Date(`${slot.date}T05:00:00Z`)) : period;
  const scheduleRows = useMemo(() => (datePeriod === period ? rows : []), [datePeriod, period, rows]);

  const availability = useMemo(() => {
    if (!validSlot) return [];
    const categories = includeAula ? [...TEACHING_ROOM_CATEGORIES, "Aula" as const] : TEACHING_ROOM_CATEGORIES;
    const scoped = buildingFilter === "ALL" ? rooms : rooms.filter((r) => r.building_id === buildingFilter);
    return computeRoomAvailability(slot, scheduleRows, scoped, bookings, categories);
  }, [bookings, buildingFilter, includeAula, rooms, scheduleRows, validSlot, slot]);

  const free = availability.filter((a) => a.state === "kosong");
  const used = availability.filter((a) => a.state === "dipakai");
  const broken = availability.filter((a) => a.state === "perbaikan");
  const buildingName = (id: string) => buildings.find((b) => b.id === id)?.name ?? "Gedung lain";
  const freeByBuilding = [...new Set(free.map((a) => a.room.building_id))]
    .map((id) => ({ id, name: buildingName(id), items: free.filter((a) => a.room.building_id === id) }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const day = slot.date ? DAY_LABELS[dayOfWeekFromDate(slot.date)] : "";
  const roomDayRows = selected
    ? scheduleRows
        .filter((r) => r.schedule.room_id === selected.room.id && r.schedule.day_of_week === dayOfWeekFromDate(slot.date))
        .sort((a, b) => a.schedule.start_time.localeCompare(b.schedule.start_time))
    : [];

  const buildingLabel =
    buildingFilter === "ALL" ? "Semua Kampus" : buildingName(buildingFilter);
  const printScope = describePrintScope([
    `${day}, ${slot.date}`,
    formatTimeRange(slot.start, slot.end),
    buildingLabel,
    includeAula ? "Termasuk Aula" : null,
  ]);
  const exportPdf = () =>
    printWithBodyClass(
      JADWAL_PRINT_BODY_CLASS,
      buildPrintFileName(["Ruang Kosong", `${day} ${slot.date}`, `${slot.start.replace(":", ".")}-${slot.end.replace(":", ".")}`, buildingLabel])
    );

  return (
    <div className="space-y-4">
      <section
        aria-label="Waktu pengecekan ruang"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
      >
        <Input
          label="Tanggal"
          type="date"
          value={slot.date}
          onChange={(e) => setSlot((w) => ({ ...w, date: e.target.value }))}
        />
        <Input
          label="Jam Mulai"
          type="time"
          value={slot.start}
          onChange={(e) => setSlot((w) => ({ ...w, start: e.target.value }))}
        />
        <Input
          label="Jam Selesai"
          type="time"
          value={slot.end}
          onChange={(e) => setSlot((w) => ({ ...w, end: e.target.value }))}
        />
        <Select
          label="Kampus"
          value={buildingFilter}
          onChange={(e) => setBuildingFilter(e.target.value)}
          options={[
            { value: "ALL", label: "Semua Kampus" },
            ...buildings.map((b) => ({ value: b.id, label: b.name })),
          ]}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" onClick={() => setSlot(defaultWindow())}>
            Sekarang
          </Button>
          <Button type="button" variant="outline" onClick={exportPdf} disabled={!validSlot || availability.length === 0}>
            <FileDown className="w-4 h-4" aria-hidden="true" />
            <span>Ekspor PDF</span>
          </Button>
          <label className="inline-flex items-center gap-2 min-h-[44px] text-sm text-slate-900 dark:text-slate-100">
            <input
              type="checkbox"
              checked={includeAula}
              onChange={(e) => setIncludeAula(e.target.checked)}
              className="w-4 h-4 accent-campus-navy"
            />
            Tampilkan Aula
          </label>
        </div>
      </section>

      {!validSlot ? (
        <p role="alert" className="p-3 rounded-lg border border-red-600 bg-red-50 dark:bg-red-950 text-xs font-medium text-red-900 dark:text-red-200">
          Isi tanggal, dan pastikan jam selesai setelah jam mulai.
        </p>
      ) : (
        <>
          {datePeriod !== period ? (
            <p className="p-3 rounded-lg border border-amber-300 bg-amber-50 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
              Tanggal ini masuk {formatPeriodLabel(datePeriod)}, sedangkan jadwal yang dibuka {formatPeriodLabel(period)}.
              Jadwal kuliah tidak dihitung; hanya status ruang dan catatan peminjaman yang ditampilkan.
            </p>
          ) : null}

          <p className="text-sm text-slate-700 dark:text-slate-300">
            <span className="font-bold text-slate-900 dark:text-slate-100">
              {free.length} dari {availability.length} ruang kosong
            </span>{" "}
            • {day}, {slot.date} • {formatTimeRange(slot.start, slot.end)}
          </p>

          {freeByBuilding.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-600 dark:text-slate-400 rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
              Tidak ada ruang kosong pada waktu ini.
            </p>
          ) : (
            freeByBuilding.map((group) => (
              <section key={group.id} aria-label={`Ruang kosong ${group.name}`} className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  {group.name} ({group.items.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
                  {group.items.map((item) => (
                    <RoomCard key={item.room.id} item={item} onSelect={setSelected} />
                  ))}
                </div>
              </section>
            ))
          )}

          {broken.length > 0 ? (
            <section aria-label="Ruang dalam perbaikan" className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Tidak bisa dipakai, sedang perbaikan ({broken.length})
              </h3>
              <p className="font-mono text-xs text-slate-700 dark:text-slate-300">
                {broken.map((b) => b.room.code).join(", ")}
              </p>
            </section>
          ) : null}

          {used.length > 0 ? (
            <details className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <summary className="min-h-[44px] flex items-center px-3 cursor-pointer text-sm font-semibold text-slate-900 dark:text-slate-100">
                Sedang dipakai kuliah ({used.length})
              </summary>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 p-3 pt-0">
                {used.map((item) => (
                  <RoomCard key={item.room.id} item={item} onSelect={setSelected} />
                ))}
              </div>
            </details>
          ) : null}
        </>
      )}

      <Drawer
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.room.code} - ${selected.room.name}` : ""}
        subtitle={selected ? `Jadwal hari ${day}, ${slot.date}` : undefined}
      >
        {selected ? (
          <div className="space-y-2">
            {roomDayRows.length === 0 ? (
              <p className="p-3 text-xs text-center text-slate-600 dark:text-slate-400 rounded-lg border border-dashed border-slate-300 dark:border-slate-700">
                Tidak ada kuliah di ruang ini pada hari {day}.
              </p>
            ) : (
              roomDayRows.map((row) => (
                <div
                  key={row.schedule.id}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300"
                >
                  <p className="font-mono font-semibold text-campus-navy dark:text-sky-300">
                    {formatTimeRange(row.schedule.start_time, row.schedule.end_time)} • {row.classLabel}
                  </p>
                  <p className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">{row.courseLabel}</p>
                  <p>{row.lecturerLabel}</p>
                </div>
              ))
            )}
            {selected.bookings.map((b) => (
              <BookingNote key={b.id} borrower={b.borrower_name} start={b.start_time} end={b.end_time} status={b.status} />
            ))}
          </div>
        ) : null}
      </Drawer>

      {validSlot && availability.length > 0 ? (
        <EmptyRoomsPrintSheet
          availability={availability}
          buildingName={buildingName}
          period={formatPeriodLabel(period)}
          scope={printScope}
        />
      ) : null}
    </div>
  );
}

function BookingNote({ borrower, start, end, status }: { borrower: string; start: string; end: string; status: string }) {
  return (
    <p className="mt-1.5 px-2 py-1 rounded-md bg-amber-50 text-[11px] text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
      Dipinjam {borrower}, {formatTimeRange(start, end)} ({status})
    </p>
  );
}

function RoomCard({ item, onSelect }: { item: RoomAvailability; onSelect: (item: RoomAvailability) => void }) {
  const { room, state, usedBy, nextUse, bookings } = item;
  const allConditional = usedBy.length > 0 && usedBy.every((r) => r.isConditional);
  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      className="w-full min-h-[44px] text-left p-3 rounded-lg border border-slate-200 bg-white hover:border-campus-navyLine hover:bg-campus-navySoft dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-800 dark:hover:bg-sky-950/30 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-campus-navy dark:text-sky-300">
          <DoorOpen className="w-4 h-4" aria-hidden="true" />
          {room.code}
        </span>
        <span className="text-[11px] text-slate-600 dark:text-slate-400">{room.capacity} kursi</span>
      </div>
      <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">{room.name}</p>
      {state === "kosong" ? (
        <p className="mt-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
          {nextUse
            ? `Kosong sampai ${nextUse.schedule.start_time}, lalu ${nextUse.classLabel}`
            : "Kosong sampai akhir hari"}
        </p>
      ) : (
        <div className="mt-1 space-y-1">
          {usedBy.map((r) => (
            <p key={r.schedule.id} className="text-xs text-slate-800 dark:text-slate-200">
              <span className="font-mono font-semibold">{r.classLabel}</span> • {r.courseLabel} (
              {formatTimeRange(r.schedule.start_time, r.schedule.end_time)})
            </p>
          ))}
          {allConditional ? <Badge tone="warning">{CONDITIONAL_CLASS_LABEL}</Badge> : null}
        </div>
      )}
      {bookings.map((b) => (
        <BookingNote key={b.id} borrower={b.borrower_name} start={b.start_time} end={b.end_time} status={b.status} />
      ))}
    </button>
  );
}
