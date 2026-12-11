"use client";

import React from "react";
import type { LucideIcon } from "lucide-react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { useIsEmbeddedPage } from "@/components/ui/embedded-page";

interface PageHeaderProps {
  icon: LucideIcon;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}

export function PageHeader({
  icon: Icon,
  title,
  description,
  actions,
}: PageHeaderProps) {
  const isEmbedded = useIsEmbeddedPage();
  // Di dalam halaman lain judul dilewati (h1 sudah ada), tetapi tombol aksinya tetap dibutuhkan.
  if (isEmbedded) {
    return actions ? (
      <div className="flex flex-wrap items-center gap-2.5">{actions}</div>
    ) : null;
  }

  return (
    <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 sm:p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <div className="flex items-start gap-4 min-w-0">
        <span className="hidden sm:inline-flex w-14 h-14 shrink-0 items-center justify-center rounded-xl border border-campus-navyLine bg-campus-navySoft text-campus-navy dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-400">
          <Icon className="w-6 h-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <Breadcrumbs />
          <h1 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {title}
          </h1>
          {description ? (
            <div className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
              {description}
            </div>
          ) : null}
        </div>
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2.5 lg:justify-end shrink-0">
          {actions}
        </div>
      ) : null}
    </section>
  );
}
