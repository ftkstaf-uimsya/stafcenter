"use client";

import React, { useMemo, useState } from "react";
import { History } from "lucide-react";
import { ActivityCard } from "@/components/beranda/activity-card";
import { Button } from "@/components/ui/button";
import { EmptyStateView, LoadingStateView } from "@/components/ui/data-states";
import { PageHeader } from "@/components/ui/page-header";
import {
  ACTIVITY_SOURCES,
  buildRecentActivity,
  formatLongDate,
  groupActivityByDate,
  type ActivityKind,
} from "@/lib/beranda/home-data";
import { useSarpras } from "@/lib/supabase/sarpras-context";

// Riwayat bertahun-tahun tidak dirender sekaligus agar HP tetap lancar.
const PAGE_SIZE = 40;

type ActivityFilter = "semua" | ActivityKind;

export function AktivitasView() {
  const {
    officeKitLoans,
    bookings,
    maintenanceLogs,
    canAccessPage,
    isSyncingDb,
  } = useSarpras();
  const [filter, setFilter] = useState<ActivityFilter>("semua");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const activity = useMemo(
    () =>
      buildRecentActivity({
        officeKitLoans,
        bookings,
        maintenanceLogs,
        canAccessPage,
      }),
    [officeKitLoans, bookings, maintenanceLogs, canAccessPage]
  );
  const filtered =
    filter === "semua"
      ? activity
      : activity.filter((item) => item.kind === filter);
  const groups = groupActivityByDate(filtered.slice(0, visibleCount));

  const chips: Array<{ id: ActivityFilter; label: string }> = [
    { id: "semua", label: "Semua" },
    ...ACTIVITY_SOURCES.filter((source) => canAccessPage(source.pageKey)).map(
      (source) => ({ id: source.kind, label: source.label })
    ),
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        icon={History}
        title="Aktivitas"
        description="Peminjaman alat kantor, reservasi, dan perbaikan dari yang terbaru."
      />

      <div
        role="group"
        aria-label="Saring aktivitas"
        className="flex gap-2 p-0.5 overflow-x-auto scrollbar-none"
      >
        {chips.map((chip) => {
          const isSelected = chip.id === filter;
          return (
            <button
              key={chip.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => {
                setFilter(chip.id);
                setVisibleCount(PAGE_SIZE);
              }}
              className={`min-h-[44px] shrink-0 px-4 rounded-full border text-sm font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400 ${
                isSelected
                  ? "border-campus-navy bg-campus-navy text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        isSyncingDb ? (
          <LoadingStateView message="Memuat aktivitas..." />
        ) : (
          <EmptyStateView
            title="Belum Ada Aktivitas"
            description="Aktivitas dari menu yang bisa Anda buka akan tampil di sini."
          />
        )
      ) : (
        groups.map((group) => (
          <section
            key={group.dateIso}
            aria-label={formatLongDate(group.dateIso)}
            className="space-y-2"
          >
            <h2 className="text-sm font-bold text-slate-700 dark:text-slate-300">
              {formatLongDate(group.dateIso)}
            </h2>
            <ul role="list" className="grid gap-3 lg:grid-cols-2">
              {group.items.map((item) => (
                <li key={item.key}>
                  <ActivityCard item={item} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      {filtered.length > visibleCount ? (
        <div className="flex justify-center">
          <Button
            variant="outline"
            onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
          >
            Tampilkan Lebih Banyak
          </Button>
        </div>
      ) : null}
    </div>
  );
}
