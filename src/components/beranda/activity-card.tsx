import React from "react";
import Link from "next/link";
import { Cable, CalendarClock, type LucideIcon, Wrench } from "lucide-react";
import {
  BookingStatusBadge,
  MaintenanceStatusBadge,
  OfficeLoanStatusBadge,
} from "@/components/sarpras/status-badges";
import type { ActivityItem, ActivityKind } from "@/lib/beranda/home-data";
import { formatWibDateTime } from "@/lib/sarpras/sirkulasi-utils";

const KIND_ICONS: Record<ActivityKind, LucideIcon> = {
  alat: Cable,
  reservasi: CalendarClock,
  perbaikan: Wrench,
};

function ActivityStatus({ item }: { item: ActivityItem }) {
  switch (item.kind) {
    case "alat":
      return <OfficeLoanStatusBadge status={item.status} />;
    case "reservasi":
      return <BookingStatusBadge status={item.status} />;
    case "perbaikan":
      return <MaintenanceStatusBadge status={item.status} />;
  }
}

export function ActivityCard({ item }: { item: ActivityItem }) {
  const Icon = KIND_ICONS[item.kind];
  return (
    <Link
      href={item.href}
      className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition-colors duration-150 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
    >
      <span className="w-10 h-10 shrink-0 inline-flex items-center justify-center rounded-full border border-campus-navyLine bg-campus-navySoft text-campus-navy dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-400">
        <Icon className="w-5 h-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-400">
            {item.code}
          </span>
          <ActivityStatus item={item} />
        </span>
        <span className="block mt-1 text-sm font-bold text-slate-900 dark:text-slate-100 break-words">
          {item.title}
        </span>
        <span className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
          {item.description}
        </span>
        <span className="block mt-1.5 text-xs text-slate-600 dark:text-slate-400">
          {formatWibDateTime(item.occurredAt)}
        </span>
      </span>
    </Link>
  );
}
