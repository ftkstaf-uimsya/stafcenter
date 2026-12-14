"use client";

import React, { useMemo } from "react";
import { Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { summarizeShownClasses, type ScheduleRow } from "@/lib/akademik/rows";
import { CONDITIONAL_CLASS_LABEL } from "@/lib/akademik/schedule";
import { PRODI_LABELS } from "@/lib/supabase/seed-data";

/** Keterangan kelas apa saja yang ada di jadwal yang sedang tampil. */
export function ShownClassesSummary({ rows }: { rows: ScheduleRow[] }) {
  const groups = useMemo(() => summarizeShownClasses(rows), [rows]);
  if (groups.length === 0) return null;
  const classCount = groups.reduce((sum, g) => sum + g.classes.length, 0);

  return (
    <section
      aria-label="Ringkasan kelas ditampilkan"
      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
    >
      <h2 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-bold text-slate-900 dark:text-slate-100">
        <Users className="w-4 h-4 text-campus-navy dark:text-sky-300" aria-hidden="true" />
        Ringkasan Kelas Ditampilkan
        <span className="font-normal text-slate-600 dark:text-slate-400">
          {classCount} kelas • {rows.length} sesi
        </span>
      </h2>
      <dl className="space-y-2">
        {groups.map((group) => (
          <div key={group.prodi} className="grid grid-cols-1 sm:grid-cols-[minmax(0,12rem)_1fr] gap-1.5 sm:gap-3">
            <dt className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {group.prodi} <span className="font-normal">- {PRODI_LABELS[group.prodi]}</span>
            </dt>
            <dd className="flex flex-wrap gap-1.5">
              {group.classes.map((cls) => (
                <span
                  key={cls.classId}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-campus-navyLine bg-campus-navySoft text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <span className="font-mono font-semibold text-campus-navy dark:text-sky-300">{cls.classLabel}</span>
                  <span>{cls.sessionCount} sesi</span>
                  {cls.isConditional ? <Badge tone="warning">{CONDITIONAL_CLASS_LABEL}</Badge> : null}
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
