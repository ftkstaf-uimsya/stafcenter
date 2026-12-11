"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { ChevronRight, TriangleAlert } from "lucide-react";
import { ActivityCard } from "@/components/beranda/activity-card";
import { QuickActions } from "@/components/beranda/quick-actions";
import { ServiceGrid } from "@/components/beranda/service-grid";
import { getDisplayName, getRoleLabel } from "@/lib/auth/permissions";
import {
  ACTIVITY_SOURCES,
  buildAttentionItems,
  buildRecentActivity,
  formatLongDate,
  getGreeting,
  isLoanPastReturnTime,
} from "@/lib/beranda/home-data";
import { useNow } from "@/lib/beranda/use-now";
import { useNavGroups } from "@/lib/navigation/use-nav-groups";
import { toWibDateIso } from "@/lib/sarpras/sirkulasi-utils";
import { useSarpras } from "@/lib/supabase/sarpras-context";

const RECENT_LIMIT = 5;
const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400";

export function BerandaView() {
  const {
    authUser,
    officeKitLoans,
    bookings,
    maintenanceLogs,
    canAccessPage,
    isSyncingDb,
  } = useSarpras();
  const { navGroups, counts } = useNavGroups();
  const now = useNow();

  const todayIso = now ? toWibDateIso(now.toISOString()) : null;

  const attentionItems = useMemo(
    () =>
      buildAttentionItems({
        openMaintenance: counts.openMaintenance,
        pendingBookings: counts.pendingBookings,
        overdueLoans: now
          ? officeKitLoans.filter((loan) => isLoanPastReturnTime(loan, now))
              .length
          : 0,
        pendingRegistrations: counts.taPendaftaranMenunggu,
        canAccessPage,
      }),
    [counts, officeKitLoans, now, canAccessPage]
  );

  const recentActivity = useMemo(
    () =>
      buildRecentActivity({
        officeKitLoans,
        bookings,
        maintenanceLogs,
        canAccessPage,
        limit: RECENT_LIMIT,
      }),
    [officeKitLoans, bookings, maintenanceLogs, canAccessPage]
  );
  const hasActivityAccess = ACTIVITY_SOURCES.some((source) =>
    canAccessPage(source.pageKey)
  );

  return (
    <div className="space-y-5">
      <section
        aria-label="Sapaan dan aksi cepat"
        className="rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="px-5 py-5 sm:px-6 bg-campus-navy text-white dark:bg-campus-navyDark">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            <span className="block text-sm font-medium text-slate-200">
              {now ? getGreeting(now) : "Selamat datang"},
            </span>
            <span className="block mt-0.5 break-words">{getDisplayName(authUser)}</span>
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-slate-200">
            <span className="px-2.5 py-0.5 font-semibold rounded-full border border-white/25 bg-white/10 text-white">
              {getRoleLabel(authUser)}
            </span>
            {todayIso ? <span>{formatLongDate(todayIso)}</span> : null}
          </div>
        </div>
        <QuickActions />
      </section>

      <ServiceGrid groups={navGroups} />

      {attentionItems.length > 0 ? (
        <section
          aria-labelledby="perlu-tindakan"
          className="rounded-xl border border-amber-300 border-l-4 border-l-campus-ochre bg-white dark:border-amber-800 dark:border-l-amber-500 dark:bg-slate-900"
        >
          <h2
            id="perlu-tindakan"
            className="flex items-center gap-2 px-4 pt-4 text-base font-bold text-slate-900 dark:text-slate-100"
          >
            <TriangleAlert
              className="w-5 h-5 text-campus-ochre dark:text-amber-400"
              aria-hidden="true"
            />
            Perlu Tindakan
          </h2>
          <ul role="list" className="p-2">
            {attentionItems.map((item) => (
              <li key={item.key}>
                <Link
                  href={item.href}
                  className={`min-h-[48px] flex items-center gap-3 px-2 py-2 rounded-lg text-sm text-slate-800 hover:bg-slate-100 transition-colors duration-150 dark:text-slate-200 dark:hover:bg-slate-800 ${FOCUS_RING}`}
                >
                  <span className="min-w-[36px] px-2 py-1 text-center font-mono text-sm font-bold rounded-lg bg-campus-ochreLight text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                    {item.count}
                  </span>
                  <span className="flex-1">{item.label}</span>
                  <ChevronRight
                    className="w-4 h-4 shrink-0 text-slate-500 dark:text-slate-400"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {hasActivityAccess ? (
        <section aria-labelledby="aktivitas-terbaru">
          <div className="flex items-center justify-between gap-3">
            <h2
              id="aktivitas-terbaru"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              Aktivitas Terbaru
            </h2>
            <Link
              href="/aktivitas"
              className={`min-h-[44px] px-2 inline-flex items-center rounded-lg text-sm font-semibold text-campus-navy hover:underline dark:text-sky-400 ${FOCUS_RING}`}
            >
              Lihat Semua
            </Link>
          </div>
          {recentActivity.length > 0 ? (
            <ul role="list" className="mt-2 grid gap-3 lg:grid-cols-2">
              {recentActivity.map((item) => (
                <li key={item.key}>
                  <ActivityCard item={item} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 p-4 rounded-xl border border-slate-200 bg-white text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              {isSyncingDb ? "Memuat aktivitas..." : "Belum ada aktivitas tercatat."}
            </p>
          )}
        </section>
      ) : null}
    </div>
  );
}
