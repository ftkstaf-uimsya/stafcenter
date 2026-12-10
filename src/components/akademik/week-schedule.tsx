"use client";

import React from "react";
import { Badge } from "@/components/ui/badge";
import { CONDITIONAL_CLASS_LABEL, DAY_LABELS, DAY_ORDER, formatTimeRange } from "@/lib/akademik/schedule";
import type { ScheduleRow } from "@/lib/akademik/rows";

export type SessionCardDetail = "kelas" | "dosen" | "ruang";

interface SessionCardProps {
  row: ScheduleRow;
  /** Info yang sudah jelas dari konteks tampilan tidak diulang di kartu; null = tampilkan semua. */
  hide: SessionCardDetail | null;
  isLive?: boolean;
  onSelect: (row: ScheduleRow) => void;
}

export function SessionCard({ row, hide, isLive = false, onSelect }: SessionCardProps) {
  const { schedule } = row;
  return (
    <button
      type="button"
      onClick={() => onSelect(row)}
      className={`w-full min-h-[44px] text-left p-3 rounded-lg border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400 ${
        isLive
          ? "border-campus-ochre bg-amber-50 dark:border-amber-500 dark:bg-amber-950/40"
          : "border-slate-200 bg-white hover:border-campus-navyLine hover:bg-campus-navySoft dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-800 dark:hover:bg-sky-950/30"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs font-semibold text-campus-navy dark:text-sky-300">
          {formatTimeRange(schedule.start_time, schedule.end_time)}
        </span>
        <span className="flex items-center gap-1.5">
          {row.isConditional ? <Badge tone="warning">{CONDITIONAL_CLASS_LABEL}</Badge> : null}
          {hide !== "kelas" ? (
            <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
              {row.classLabel}
            </span>
          ) : null}
        </span>
      </div>
      <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
        {row.courseLabel}
        {row.course ? (
          <span className="ml-1 text-xs font-normal text-slate-600 dark:text-slate-400">
            ({row.course.sks} SKS)
          </span>
        ) : null}
      </p>
      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
        {[hide !== "dosen" ? row.lecturerLabel : null, hide !== "ruang" ? row.roomLabel : null]
          .filter(Boolean)
          .join(" • ")}
      </p>
    </button>
  );
}

interface WeekScheduleProps {
  rows: ScheduleRow[];
  hide: SessionCardDetail | null;
  onSelect: (row: ScheduleRow) => void;
}

/** Kolom per hari di layar lebar; di bawah 1024px berubah menjadi daftar per hari. */
export function WeekSchedule({ rows, hide, onSelect }: WeekScheduleProps) {
  const days = DAY_ORDER.filter((day) => rows.some((r) => r.schedule.day_of_week === day));
  if (days.length === 0) {
    return (
      <p className="p-6 text-center text-sm text-slate-600 dark:text-slate-400 rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
        Tidak ada sesi kuliah untuk pilihan ini.
      </p>
    );
  }
  return (
    <div className="grid grid-cols-1 lg:grid-flow-col lg:auto-cols-fr gap-3">
      {days.map((day) => {
        const dayRows = rows
          .filter((r) => r.schedule.day_of_week === day)
          .sort((a, b) => a.schedule.start_time.localeCompare(b.schedule.start_time));
        return (
          <section
            key={day}
            aria-label={`Jadwal hari ${DAY_LABELS[day]}`}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 p-2.5 space-y-2"
          >
            <h3 className="px-1 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              {DAY_LABELS[day]}
              <span className="ml-1 font-normal normal-case text-slate-500 dark:text-slate-400">
                ({dayRows.length})
              </span>
            </h3>
            {dayRows.map((row) => (
              <SessionCard key={row.schedule.id} row={row} hide={hide} onSelect={onSelect} />
            ))}
          </section>
        );
      })}
    </div>
  );
}
