"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home } from "lucide-react";
import { MobileGroupSheet } from "@/components/layout/mobile-group-sheet";
import { HOME_HREF } from "@/lib/auth/permissions";
import {
  countGroupAlerts,
  getActiveGroupKey,
  type NavGroup,
} from "@/lib/navigation/nav-config";

const ITEM_CLASS =
  "relative w-full min-h-[56px] flex flex-col items-center justify-center gap-1 rounded-lg px-1 py-1 text-[11px] leading-tight text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-300";
const ITEM_ACTIVE = "bg-white/15 text-white font-bold";
const ITEM_IDLE = "text-slate-200 font-medium hover:text-white";

// Enam item memenuhi lebar layar; item ketujuh dan seterusnya dicapai dengan menggeser.
const SLOT_CLASS = "flex-[1_0_16.6667%] min-w-[64px] snap-start";

export function MobileGroupNav({ groups }: { groups: NavGroup[] }) {
  const pathname = usePathname();
  const [openGroupKey, setOpenGroupKey] = useState<string | null>(null);
  const [hiddenSides, setHiddenSides] = useState({ left: false, right: false });
  const scrollerRef = useRef<HTMLUListElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  // Meja Kerja cukup lewat grid layanan Beranda agar navigasi bawah tetap ringkas.
  const navItems = groups.filter((group) => group.key !== "ruang-kerja");
  const activeKey = pathname.startsWith(HOME_HREF)
    ? "beranda"
    : getActiveGroupKey(navItems, pathname);
  const openGroup = navItems.find((group) => group.key === openGroupKey);

  const updateHiddenSides = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setHiddenSides((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right }
    );
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    updateHiddenSides();
    const observer = new ResizeObserver(updateHiddenSides);
    observer.observe(el);
    return () => observer.disconnect();
  }, [updateHiddenSides, navItems.length]);

  // Menggeser scroller langsung, bukan scrollIntoView, agar halaman tidak ikut melompat.
  useEffect(() => {
    const el = scrollerRef.current;
    const item = el?.querySelector<HTMLElement>(`[data-nav-key="${activeKey}"]`);
    if (!el || !item) return;
    el.scrollTo({
      left: item.offsetLeft - (el.clientWidth - item.offsetWidth) / 2,
    });
  }, [activeKey, navItems.length]);

  const closeSheet = useCallback(() => {
    setOpenGroupKey(null);
    triggerRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <>
      <nav
        aria-label="Navigasi Grup Menu"
        className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-campus-navyDark dark:bg-slate-950 text-white border-t border-white/10"
      >
        <ul
          ref={scrollerRef}
          role="list"
          onScroll={updateHiddenSides}
          className="relative flex px-1 py-1 overflow-x-auto overscroll-x-contain snap-x scrollbar-none"
        >
          <li data-nav-key="beranda" className={SLOT_CLASS}>
            <Link
              href={HOME_HREF}
              aria-current={activeKey === "beranda" ? "page" : undefined}
              className={`${ITEM_CLASS} ${
                activeKey === "beranda" ? ITEM_ACTIVE : ITEM_IDLE
              }`}
            >
              <Home
                className={`w-5 h-5 shrink-0 ${
                  activeKey === "beranda" ? "text-amber-300" : ""
                }`}
                aria-hidden="true"
              />
              <span>Beranda</span>
            </Link>
          </li>
          {navItems.map((group) => {
            const Icon = group.icon;
            const isActive = group.key === activeKey;
            const alerts = countGroupAlerts(group);
            return (
              <li key={group.key} data-nav-key={group.key} className={SLOT_CLASS}>
                <button
                  type="button"
                  onClick={(event) => {
                    triggerRef.current = event.currentTarget;
                    setOpenGroupKey(group.key);
                  }}
                  aria-haspopup="dialog"
                  aria-expanded={group.key === openGroupKey}
                  aria-current={isActive ? "true" : undefined}
                  className={`${ITEM_CLASS} ${isActive ? ITEM_ACTIVE : ITEM_IDLE}`}
                >
                  <span className="relative">
                    <Icon
                      className={`w-5 h-5 shrink-0 ${
                        isActive ? "text-amber-300" : ""
                      }`}
                      aria-hidden="true"
                    />
                    {alerts > 0 ? (
                      <span
                        aria-hidden="true"
                        className="absolute -top-1.5 left-3 min-w-[18px] h-[18px] px-1 inline-flex items-center justify-center rounded-full bg-amber-400 text-slate-950 text-[10px] font-mono font-bold leading-none"
                      >
                        {alerts > 99 ? "99+" : alerts}
                      </span>
                    ) : null}
                  </span>
                  <span>{group.shortLabel}</span>
                  {alerts > 0 ? (
                    <span className="sr-only">, {alerts} perlu tindakan</span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
        {hiddenSides.left ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-8 shadow-[inset_20px_0_14px_-12px_rgba(0,0,0,0.75)] dark:shadow-[inset_20px_0_14px_-12px_rgba(148,163,184,0.45)]"
          />
        ) : null}
        {hiddenSides.right ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-8 shadow-[inset_-20px_0_14px_-12px_rgba(0,0,0,0.75)] dark:shadow-[inset_-20px_0_14px_-12px_rgba(148,163,184,0.45)]"
          />
        ) : null}
      </nav>

      {openGroup ? (
        <MobileGroupSheet
          key={openGroup.key}
          group={openGroup}
          pathname={pathname}
          onClose={closeSheet}
        />
      ) : null}
    </>
  );
}
