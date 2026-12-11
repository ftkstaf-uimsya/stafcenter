"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import {
  buildNavGroups,
  countNavLinks,
  flattenNavLinks,
  isNavLinkActive,
  isNavParent,
  type NavBadgeTone,
  type NavGroup,
  type NavLinkItem,
  type NavParentItem,
} from "@/lib/navigation/nav-config";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const CLOSED_SECTIONS_STORAGE_KEY = "ftkuimsya.sidebar.closedSections";

const BADGE_TONE_CLASSES: Record<NavBadgeTone, string> = {
  info: "bg-white/10 text-slate-100 border-white/15",
  warning: "bg-amber-400/15 text-amber-200 border-amber-300/40",
  danger: "bg-red-500/20 text-red-100 border-red-300/40",
};

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300";

function NavBadge({ count, tone }: { count?: number; tone?: NavBadgeTone }) {
  if (count === undefined || count <= 0) return null;
  return (
    <span
      className={`min-w-[26px] px-2 py-0.5 text-center text-[11px] font-mono font-bold rounded-full border ${
        BADGE_TONE_CLASSES[tone || "info"]
      }`}
    >
      {count}
    </span>
  );
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const pathname = usePathname();
  const {
    rooms,
    assets,
    bookings,
    maintenanceLogs,
    consumables,
    lecturers,
    courses,
    campusOfficials,
    campusUnits,
    maintenanceVendors,
    academicClasses,
    officeKitLoans,
    thesisWorkflows,
    canAccessPage,
    defaultHomeHref,
    authUser,
    isLiveSupabase,
    setCommandSearchOpen,
  } = useSarpras();
  const [closedSections, setClosedSections] = useState<string[]>([]);

  useEffect(() => {
    const saved = localStorage.getItem(CLOSED_SECTIONS_STORAGE_KEY);
    if (!saved) return;
    try {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        setClosedSections(
          parsed.filter((key): key is string => typeof key === "string")
        );
      }
    } catch {
      localStorage.removeItem(CLOSED_SECTIONS_STORAGE_KEY);
    }
  }, []);

  const toggleSection = (key: string) => {
    setClosedSections((prev) => {
      const next = prev.includes(key)
        ? prev.filter((k) => k !== key)
        : [...prev, key];
      localStorage.setItem(CLOSED_SECTIONS_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const navGroups = useMemo(() => {
    const countActiveThesis = (
      track: "skripsi" | "artikel_jurnal",
      stage: "proposal" | "sidang"
    ) =>
      thesisWorkflows.filter(
        (w) =>
          w.track === track &&
          w.stage === stage &&
          w.board_column !== "selesai_arsip"
      ).length;

    return buildNavGroups({
      canAccessPage,
      isMasterAdmin: authUser?.role === "master_admin",
      counts: {
        activeOfficeLoans: officeKitLoans.filter((l) => l.status === "Dipinjam")
          .length,
        pendingBookings: bookings.filter(
          (b) => b.status === "Menunggu Persetujuan"
        ).length,
        openMaintenance: maintenanceLogs.filter(
          (m) => m.status !== "Selesai Diperbaiki"
        ).length,
        lowStock: consumables.filter((c) => c.current_stock < c.min_stock)
          .length,
        damagedAssets: assets.filter(
          (a) => a.condition === "Rusak Berat" || a.condition === "Rusak Ringan"
        ).length,
        rooms: rooms.length,
        academicClasses: academicClasses.length,
        lecturers: lecturers.length,
        courses: courses.length,
        campusOfficials: campusOfficials.length,
        campusUnits: campusUnits.length,
        maintenanceVendors: maintenanceVendors.length,
        skripsiProposal: countActiveThesis("skripsi", "proposal"),
        skripsiSidang: countActiveThesis("skripsi", "sidang"),
        artikelProposal: countActiveThesis("artikel_jurnal", "proposal"),
        artikelSidang: countActiveThesis("artikel_jurnal", "sidang"),
      },
    });
  }, [
    rooms,
    assets,
    bookings,
    maintenanceLogs,
    consumables,
    lecturers,
    courses,
    campusOfficials,
    campusUnits,
    maintenanceVendors,
    academicClasses,
    officeKitLoans,
    thesisWorkflows,
    canAccessPage,
    authUser,
  ]);

  const mobileBottomItems = flattenNavLinks(
    navGroups.filter(
      (g) => g.key !== "ruang-kerja" && g.key !== "master-admin"
    )
  ).slice(0, 6);
  const mobileGridColsClass = [
    "grid-cols-1",
    "grid-cols-1",
    "grid-cols-2",
    "grid-cols-3",
    "grid-cols-4",
    "grid-cols-5",
    "grid-cols-6",
  ][mobileBottomItems.length];

  const userRoleLabel = authUser
    ? authUser.role === "master_admin"
      ? "Master Admin"
      : "Staf"
    : "Mode Seed Lokal";

  const renderLink = (item: NavLinkItem, iconOnly: boolean) => {
    const Icon = item.icon;
    const isActive = isNavLinkActive(item, pathname);
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          onClick={onCloseMobile}
          aria-current={isActive ? "page" : undefined}
          title={iconOnly ? item.label : undefined}
          className={`min-h-[44px] flex items-center gap-3 rounded-lg text-sm transition-colors duration-150 ${FOCUS_RING} ${
            iconOnly ? "justify-center px-2" : "justify-between px-3 py-2"
          } ${
            isActive
              ? "bg-white/15 text-white font-semibold"
              : "text-slate-200 font-medium hover:bg-white/10 hover:text-white"
          }`}
        >
          <span className="flex items-center gap-3 min-w-0">
            <Icon
              className={`w-5 h-5 shrink-0 ${
                isActive ? "text-amber-300" : "text-slate-300"
              }`}
              aria-hidden={true}
            />
            {iconOnly ? (
              <span className="sr-only">{item.label}</span>
            ) : (
              <span className="truncate">{item.label}</span>
            )}
          </span>
          {!iconOnly ? (
            <NavBadge count={item.badgeCount} tone={item.badgeTone} />
          ) : null}
        </Link>
      </li>
    );
  };

  const renderParent = (parent: NavParentItem) => {
    const Icon = parent.icon;
    const isParentActive = pathname.startsWith(parent.activePrefix);
    const isOpen =
      isParentActive || !closedSections.includes(`item:${parent.key}`);
    return (
      <li key={parent.key}>
        <button
          type="button"
          onClick={() => toggleSection(`item:${parent.key}`)}
          aria-expanded={isOpen}
          className={`w-full min-h-[44px] flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm transition-colors duration-150 ${FOCUS_RING} ${
            isParentActive
              ? "text-white font-semibold"
              : "text-slate-200 font-medium hover:bg-white/10 hover:text-white"
          }`}
        >
          <span className="flex items-center gap-3 min-w-0">
            <Icon
              className={`w-5 h-5 shrink-0 ${
                isParentActive ? "text-amber-300" : "text-slate-300"
              }`}
              aria-hidden="true"
            />
            <span className="truncate">{parent.label}</span>
          </span>
          <span className="flex items-center gap-1.5 shrink-0">
            <NavBadge count={parent.badgeCount} tone={parent.badgeTone} />
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-150 ${
                isOpen ? "rotate-0" : "-rotate-90"
              }`}
              aria-hidden="true"
            />
          </span>
        </button>
        {isOpen ? (
          <ul
            className="mt-1 ml-5 pl-3 space-y-1 border-l border-white/15"
            role="list"
          >
            {parent.children.map((child) => renderLink(child, false))}
          </ul>
        ) : null}
      </li>
    );
  };

  const renderGroup = (group: NavGroup) => {
    const GroupIcon = group.icon;
    const sectionKey = `group:${group.key}`;
    const hasActiveLink = flattenNavLinks([group]).some((item) =>
      isNavLinkActive(item, pathname)
    );
    const isOpen = hasActiveLink || !closedSections.includes(sectionKey);
    return (
      <div
        key={group.key}
        className="rounded-xl border border-white/10 bg-white/[0.04]"
      >
        <button
          type="button"
          onClick={() => toggleSection(sectionKey)}
          aria-expanded={isOpen}
          className={`w-full min-h-[48px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left hover:bg-white/5 ${FOCUS_RING}`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/10">
              <GroupIcon className="w-4 h-4 text-slate-100" aria-hidden="true" />
            </span>
            <span className="truncate text-xs font-bold uppercase tracking-wider text-white">
              {group.label}
            </span>
          </span>
          <span className="flex items-center gap-2 shrink-0">
            <span className="min-w-[24px] px-1.5 py-0.5 text-center text-[11px] font-mono font-bold rounded-md bg-white/10 text-slate-100">
              {countNavLinks(group)}
            </span>
            <ChevronDown
              className={`w-4 h-4 text-slate-200 transition-transform duration-150 ${
                isOpen ? "rotate-0" : "-rotate-90"
              }`}
              aria-hidden="true"
            />
          </span>
        </button>
        {isOpen ? (
          <ul className="px-2 pb-2 space-y-1" role="list">
            {group.entries.map((entry) =>
              isNavParent(entry) ? renderParent(entry) : renderLink(entry, false)
            )}
          </ul>
        ) : null}
      </div>
    );
  };

  const renderIconOnlyNav = () => (
    <div className="space-y-2">
      {navGroups.map((group, index) => (
        <ul
          key={group.key}
          role="list"
          aria-label={group.label}
          className={`space-y-1 ${
            index > 0 ? "pt-2 border-t border-white/10" : ""
          }`}
        >
          {flattenNavLinks([group]).map((item) => renderLink(item, true))}
        </ul>
      ))}
    </div>
  );

  const userCard = (
    <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-white/10 bg-white/[0.04]">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-white truncate">
          {authUser ? authUser.fullName : "Biro Umum & Sarpras"}
        </p>
        <p className="text-[11px] text-slate-300 truncate">{userRoleLabel}</p>
      </div>
      <span className="inline-flex items-center gap-1.5 shrink-0 px-2 py-1 rounded-full bg-black/25 text-[10px] font-semibold text-slate-100">
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            isLiveSupabase ? "bg-emerald-400" : "bg-amber-400"
          }`}
          aria-hidden="true"
        />
        {isLiveSupabase ? "Sinkron Aktif" : "Data Seed"}
      </span>
    </div>
  );

  return (
    <>
      {/* Sidebar Desktop */}
      <aside
        aria-label="Navigasi Utama FTK UIMSYA"
        className={`hidden lg:flex lg:flex-col lg:shrink-0 lg:sticky lg:top-0 lg:z-40 lg:h-dvh bg-campus-navyDark dark:bg-slate-950 text-white border-r border-slate-900 transition-[width] duration-150 ${
          collapsed ? "lg:w-20" : "lg:w-80"
        }`}
      >
        <div className="h-16 shrink-0 flex items-center px-5 border-b border-white/10">
          {collapsed ? (
            <Link
              href={defaultHomeHref}
              aria-label="Beranda FTK UIMSYA"
              className={`px-1 py-1 text-sm font-bold tracking-wider text-white rounded ${FOCUS_RING}`}
            >
              FTK
            </Link>
          ) : (
            <Link
              href={defaultHomeHref}
              className={`min-w-0 rounded px-1 py-0.5 ${FOCUS_RING}`}
            >
              <span className="block text-base font-extrabold tracking-[0.12em] text-white leading-none">
                FTK UIMSYA
              </span>
              <span className="block mt-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-300">
                Administrasi Kampus
              </span>
            </Link>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={
            collapsed ? "Perluas sidebar navigasi" : "Ciutkan sidebar navigasi"
          }
          aria-expanded={!collapsed}
          className="absolute top-3 -right-[22px] z-10 w-11 h-11 inline-flex items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
        >
          {collapsed ? (
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          ) : (
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          )}
        </button>

        <nav className="relative flex-1 p-3 overflow-y-auto">
          {collapsed ? (
            renderIconOnlyNav()
          ) : (
            <div className="space-y-3">{navGroups.map(renderGroup)}</div>
          )}
        </nav>

        <div className="p-3 border-t border-white/10">
          {collapsed ? (
            <span
              className="flex justify-center"
              title={isLiveSupabase ? "Sinkron Aktif" : "Data Seed"}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isLiveSupabase ? "bg-emerald-400" : "bg-amber-400"
                }`}
                aria-hidden="true"
              />
              <span className="sr-only">
                {isLiveSupabase ? "Sinkron Aktif" : "Data Seed"}
              </span>
            </span>
          ) : (
            userCard
          )}
        </div>
      </aside>

      {/* Drawer Navigasi Mobile */}
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menu Navigasi Mobile"
        >
          <div
            className="fixed inset-0 bg-slate-950/75"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-80 max-w-[85vw] bg-campus-navyDark dark:bg-slate-950 text-white flex flex-col h-full shadow-2xl">
            <div className="h-16 flex items-center justify-between px-4 border-b border-white/10">
              <span className="text-base font-extrabold tracking-[0.12em] text-white">
                FTK UIMSYA
              </span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Tutup menu navigasi"
                className={`min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-slate-200 hover:text-white hover:bg-white/10 ${FOCUS_RING}`}
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <nav className="flex-1 p-3 overflow-y-auto space-y-3">
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  setCommandSearchOpen(true);
                }}
                className={`w-full min-h-[44px] flex items-center justify-between px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 text-xs text-slate-200 ${FOCUS_RING}`}
              >
                <span>Cari ruang, kelas, aset...</span>
                <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-black/30 text-slate-200">
                  Ctrl+K
                </kbd>
              </button>
              {navGroups.map(renderGroup)}
            </nav>
            <div className="p-3 border-t border-white/10">{userCard}</div>
          </div>
        </div>
      ) : null}

      {/* Bottom Navigation Bar untuk Mobile (Reflow Navigasi Mobile R-03) */}
      {mobileBottomItems.length > 0 ? (
        <nav
          aria-label="Navigasi Cepat Mobile"
          className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-campus-navyDark dark:bg-slate-950 text-white border-t border-white/10 px-1 py-1"
        >
          <ul className={`grid ${mobileGridColsClass} gap-0.5`} role="list">
            {mobileBottomItems.map((item) => {
              const Icon = item.icon;
              const isActive = isNavLinkActive(item, pathname);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={`min-h-[48px] flex flex-col items-center justify-center rounded-lg px-1 py-1 text-[10px] font-medium transition-colors ${FOCUS_RING} ${
                      isActive
                        ? "bg-white/15 text-white font-bold"
                        : "text-slate-200 hover:text-white"
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? "text-amber-300" : ""
                      }`}
                      aria-hidden={true}
                    />
                    <span className="mt-0.5 truncate max-w-full">
                      {item.shortLabel}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}
    </>
  );
}
