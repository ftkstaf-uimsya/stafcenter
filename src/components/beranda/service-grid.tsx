"use client";

import React, { useEffect, useId, useState } from "react";
import Link from "next/link";
import { ChevronUp, Ellipsis } from "lucide-react";
import {
  flattenNavLinks,
  getAlertCount,
  type NavGroup,
} from "@/lib/navigation/nav-config";

const EXPANDED_STORAGE_KEY = "ftkuimsya.beranda.layananTerbuka";
const COLLAPSED_COUNT = 7;

const TILE_CLASS =
  "group w-full min-h-[84px] flex flex-col items-center gap-1.5 px-1 py-2 rounded-lg text-xs leading-tight text-center font-medium text-slate-800 hover:bg-slate-100 transition-colors duration-150 dark:text-slate-200 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400";
const ICON_CLASS =
  "relative w-12 h-12 shrink-0 inline-flex items-center justify-center rounded-full border border-campus-navyLine bg-campus-navySoft text-campus-navy dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-400";

export function ServiceGrid({ groups }: { groups: NavGroup[] }) {
  const headingId = useId();
  const listId = useId();
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setExpanded(localStorage.getItem(EXPANDED_STORAGE_KEY) === "true");
  }, []);

  const toggleExpanded = () => {
    localStorage.setItem(EXPANDED_STORAGE_KEY, String(!expanded));
    setExpanded(!expanded);
  };

  const links = flattenNavLinks(groups);
  // Tombol hanya berguna bila menyembunyikan lebih dari satu menu; satu menu cukup menempati kotak tombol itu.
  const isCollapsible = links.length > COLLAPSED_COUNT + 1;
  const visibleLinks =
    isCollapsible && !expanded ? links.slice(0, COLLAPSED_COUNT) : links;

  return (
    <section
      aria-labelledby={headingId}
      className="p-4 sm:p-5 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      <h2
        id={headingId}
        className="text-base font-bold text-slate-900 dark:text-slate-100"
      >
        Layanan
      </h2>
      <ul
        id={listId}
        role="list"
        className="mt-3 grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-x-1 gap-y-2"
      >
        {visibleLinks.map((item) => {
          const Icon = item.icon;
          const alerts = getAlertCount(item);
          return (
            <li key={item.href}>
              <Link href={item.href} title={item.label} className={TILE_CLASS}>
                <span className={ICON_CLASS}>
                  <Icon className="w-5 h-5" aria-hidden="true" />
                  {alerts > 0 ? (
                    <span
                      aria-hidden="true"
                      className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 inline-flex items-center justify-center rounded-full bg-campus-ochre text-white text-[11px] font-mono font-bold leading-none"
                    >
                      {alerts > 99 ? "99+" : alerts}
                    </span>
                  ) : null}
                </span>
                <span>{item.shortLabel}</span>
                {alerts > 0 ? (
                  <span className="sr-only">, {alerts} perlu tindakan</span>
                ) : null}
              </Link>
            </li>
          );
        })}
        {isCollapsible ? (
          <li>
            <button
              type="button"
              onClick={toggleExpanded}
              aria-expanded={expanded}
              aria-controls={listId}
              className={TILE_CLASS}
            >
              <span className={ICON_CLASS}>
                {expanded ? (
                  <ChevronUp className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Ellipsis className="w-5 h-5" aria-hidden="true" />
                )}
              </span>
              <span>{expanded ? "Lebih Sedikit" : "Lebih Banyak"}</span>
            </button>
          </li>
        ) : null}
      </ul>
    </section>
  );
}
