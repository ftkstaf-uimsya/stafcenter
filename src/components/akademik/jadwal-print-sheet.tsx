"use client";

import React from "react";
import { PrintSheet } from "@/components/akademik/print-sheet";
import { summarizeShownClasses, type ScheduleRow } from "@/lib/akademik/rows";
import { CONDITIONAL_CLASS_LABEL, DAY_LABELS, DAY_ORDER, formatTimeRange } from "@/lib/akademik/schedule";

interface JadwalPrintSheetProps {
  rows: ScheduleRow[];
  period: string;
  scope: string;
}

const CELL = "border border-black px-1.5 py-1 align-top text-left";

export function JadwalPrintSheet({ rows, period, scope }: JadwalPrintSheetProps) {
  const days = DAY_ORDER.filter((day) => rows.some((r) => r.schedule.day_of_week === day));
  const summary = summarizeShownClasses(rows);

  return (
    <PrintSheet title="Jadwal Kuliah" period={period} scope={scope}>
      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-gray-200">
            {["Jam", "Kelas", "Mata Kuliah", "Dosen", "Ruang", "Keterangan"].map((h) => (
              <th key={h} className={`${CELL} font-bold`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        {days.map((day) => (
          <tbody key={day}>
            <tr className="break-inside-avoid">
              <th colSpan={6} className={`${CELL} bg-gray-100 font-bold uppercase`}>
                {DAY_LABELS[day]}
              </th>
            </tr>
            {rows
              .filter((r) => r.schedule.day_of_week === day)
              .sort((a, b) => a.schedule.start_time.localeCompare(b.schedule.start_time))
              .map((row) => (
                <tr key={row.schedule.id} className="break-inside-avoid">
                  <td className={`${CELL} font-mono whitespace-nowrap`}>
                    {formatTimeRange(row.schedule.start_time, row.schedule.end_time)}
                  </td>
                  <td className={`${CELL} font-mono whitespace-nowrap`}>{row.classLabel}</td>
                  <td className={CELL}>
                    {row.courseLabel}
                    {row.course ? ` (${row.course.sks} SKS)` : ""}
                  </td>
                  <td className={CELL}>{row.lecturerLabel}</td>
                  <td className={`${CELL} font-mono whitespace-nowrap`}>{row.roomLabel}</td>
                  <td className={CELL}>{row.isConditional ? CONDITIONAL_CLASS_LABEL : ""}</td>
                </tr>
              ))}
          </tbody>
        ))}
      </table>

      {summary.length > 0 ? (
        <section className="mt-4 break-inside-avoid">
          <h2 className="font-bold">
            Ringkasan Kelas Ditampilkan: {summary.reduce((n, g) => n + g.classes.length, 0)} kelas, {rows.length} sesi
          </h2>
          {summary.map((group) => (
            <p key={group.prodi}>
              <span className="font-semibold">{group.prodi}:</span>{" "}
              {group.classes
                .map((c) => `${c.classLabel} (${c.sessionCount} sesi${c.isConditional ? `, ${CONDITIONAL_CLASS_LABEL}` : ""})`)
                .join(", ")}
            </p>
          ))}
        </section>
      ) : null}
    </PrintSheet>
  );
}
