"use client";

import React from "react";
import Link from "next/link";
import { Building2, Menu, Search } from "lucide-react";
import { UserMenu } from "@/components/layout/user-menu";
import { useSarpras } from "@/lib/supabase/sarpras-context";

interface HeaderProps {
  onOpenMobileMenu: () => void;
}

export function Header({ onOpenMobileMenu }: HeaderProps) {
  const { setCommandSearchOpen, defaultHomeHref } = useSarpras();

  return (
    <header className="sticky top-0 z-30 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
      <div className="flex items-center justify-between gap-3 px-4 sm:px-6 lg:pl-10 h-16">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Buka menu navigasi"
            className="lg:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400 shrink-0"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>
          <Link
            href={defaultHomeHref}
            className="flex items-center gap-3 min-w-0 rounded-lg px-1 py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
          >
            <span className="w-10 h-10 shrink-0 inline-flex items-center justify-center rounded-full border border-slate-200 bg-campus-navySoft text-campus-navy dark:border-slate-700 dark:bg-slate-800 dark:text-sky-400">
              <Building2 className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="truncate text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              StafCenter
            </span>
          </Link>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCommandSearchOpen(true)}
            aria-label="Buka pencarian cepat lintas modul"
            className="min-h-[44px] min-w-[44px] px-3 py-1.5 inline-flex items-center justify-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
          >
            <Search className="w-4 h-4 text-campus-navy dark:text-sky-400" aria-hidden="true" />
            <span className="hidden md:inline">Cari Cepat</span>
            <kbd className="hidden lg:inline px-1.5 py-0.5 text-[10px] font-mono rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400">
              Ctrl K
            </kbd>
          </button>

          <UserMenu />
        </div>
      </div>
    </header>
  );
}
