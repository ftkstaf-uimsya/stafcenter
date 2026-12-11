"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { findRoomScheduleClashes, type TimeWindow } from "@/lib/akademik/room-availability";
import { buildScheduleRows } from "@/lib/akademik/rows";
import {
  addMinutesToTime,
  CONDITIONAL_CLASS_LABEL,
  formatTimeRange,
  getCurrentPeriodKey,
  getJakartaDateString,
  getJakartaDayAndTime,
} from "@/lib/akademik/schedule";
import { useJadwal } from "@/lib/akademik/use-jadwal";
import { useSarpras } from "@/lib/supabase/sarpras-context";

function currentMinute(): TimeWindow {
  const { time } = getJakartaDayAndTime();
  return { date: getJakartaDateString(), start: time, end: addMinutesToTime(time, 1) };
}

interface RoomScheduleNoticeProps {
  roomId: string;
  /** Tanpa jendela waktu, yang diperiksa adalah saat ini (WIB). */
  slot?: TimeWindow;
  /** Kelas peminjam sendiri tidak perlu diperingatkan atas kuliahnya sendiri. */
  excludeClassId?: string;
}

/** Peringatan yang tidak memblokir: ruang terpilih sedang/akan dipakai kuliah. */
export function RoomScheduleNotice({ roomId, slot, excludeClassId }: RoomScheduleNoticeProps) {
  const { academicClasses, courses, lecturers, rooms } = useSarpras();
  const { data } = useJadwal();
  const [now, setNow] = useState(currentMinute);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(currentMinute()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const rows = useMemo(
    () =>
      data
        ? buildScheduleRows(data.activePeriod, data.schedules, { academicClasses, courses, lecturers, rooms })
        : [],
    [academicClasses, courses, data, lecturers, rooms]
  );

  const checked = slot ?? now;
  if (!data || !roomId || !checked.date || !(checked.start < checked.end)) return null;
  if (getCurrentPeriodKey(new Date(`${checked.date}T05:00:00Z`)) !== data.activePeriod) return null;

  const clashes = findRoomScheduleClashes(rows, roomId, checked).filter(
    (row) => !excludeClassId || row.schedule.class_id !== excludeClassId
  );
  if (clashes.length === 0) return null;

  return (
    <div
      role="status"
      className="flex items-start gap-2 p-3 rounded-lg border border-amber-300 bg-amber-50 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200"
    >
      <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
      <div className="space-y-0.5">
        <p className="font-semibold">
          Ruang {rooms.find((room) => room.id === roomId)?.code ?? "ini"} terjadwal untuk kuliah pada waktu tersebut:
        </p>
        {clashes.map((row) => (
          <p key={row.schedule.id}>
            {row.classLabel} • {row.courseLabel} ({formatTimeRange(row.schedule.start_time, row.schedule.end_time)})
            {row.isConditional ? ` • ${CONDITIONAL_CLASS_LABEL}` : ""}
          </p>
        ))}
      </div>
    </div>
  );
}
