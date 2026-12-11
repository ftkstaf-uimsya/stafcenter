"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, CircleUserRound, LogOut, Moon, Sun, User, Users } from "lucide-react";
import { getDisplayName, getRoleLabel } from "@/lib/auth/permissions";
import { useSarpras } from "@/lib/supabase/sarpras-context";

const MENU_ITEM_CLASS =
  "w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400";

export function UserMenu() {
  const { authUser, signOut, theme, toggleTheme } = useSarpras();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const displayName = getDisplayName(authUser);
  const roleLabel = getRoleLabel(authUser);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Buka menu akun"
        className="min-h-[44px] inline-flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-full border border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
      >
        <span className="w-9 h-9 inline-flex items-center justify-center rounded-full bg-campus-navy text-white dark:bg-sky-500 dark:text-slate-950">
          <User className="w-4 h-4" aria-hidden="true" />
        </span>
        <span className="hidden sm:block text-left leading-tight">
          <span className="block text-sm font-bold text-slate-900 dark:text-slate-100 max-w-[160px] truncate">
            {displayName}
          </span>
          <span className="block text-[11px] text-slate-600 dark:text-slate-400">
            Akun & Tema
          </span>
        </span>
        <ChevronDown
          className="hidden sm:block w-4 h-4 text-slate-500 dark:text-slate-400"
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Menu akun"
          className="absolute right-0 mt-2 w-64 z-50 p-2 rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="px-3 py-2.5 mb-1 rounded-lg bg-slate-50 dark:bg-slate-800">
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
              {displayName}
            </p>
            <span className="inline-block mt-1 px-2 py-0.5 text-[11px] font-semibold rounded-full border border-campus-navyLine bg-campus-navySoft text-campus-navy dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300">
              {roleLabel}
            </span>
          </div>

          <button
            type="button"
            role="menuitem"
            onClick={toggleTheme}
            className={`${MENU_ITEM_CLASS} text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800`}
          >
            {theme === "light" ? (
              <Moon className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Sun className="w-4 h-4 text-amber-300" aria-hidden="true" />
            )}
            <span>
              {theme === "light" ? "Aktifkan Tema Gelap" : "Aktifkan Tema Terang"}
            </span>
          </button>

          <Link
            href="/profil"
            role="menuitem"
            onClick={() => setOpen(false)}
            className={`${MENU_ITEM_CLASS} text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800`}
          >
            <CircleUserRound className="w-4 h-4" aria-hidden="true" />
            <span>Profil &amp; Bantuan</span>
          </Link>

          {authUser?.role === "master_admin" ? (
            <Link
              href="/sarpras/akun"
              role="menuitem"
              onClick={() => setOpen(false)}
              className={`${MENU_ITEM_CLASS} text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800`}
            >
              <Users className="w-4 h-4" aria-hidden="true" />
              <span>Kelola Akun Staf</span>
            </Link>
          ) : null}

          {authUser ? (
            <>
              <div className="my-1 border-t border-slate-200 dark:border-slate-700" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  void signOut();
                }}
                className={`${MENU_ITEM_CLASS} font-bold text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40`}
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Keluar</span>
              </button>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
