"use client";

import React, { useRef } from "react";
import type { LucideIcon } from "lucide-react";

export interface SegmentedTab<T extends string> {
  id: T;
  label: string;
  count?: number;
  badge?: string;
  icon?: LucideIcon;
}

interface SegmentedTabsProps<T extends string> {
  tabs: SegmentedTab<T>[];
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  /** Satu baris; pembungkusnya yang menyediakan gulir ke samping. */
  nowrap?: boolean;
}

export function SegmentedTabs<T extends string>({
  tabs,
  activeId,
  onChange,
  ariaLabel,
  nowrap = false,
}: SegmentedTabsProps<T>) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const focusTab = (index: number) => {
    const nextIndex = (index + tabs.length) % tabs.length;
    onChange(tabs[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  };

  const handleKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      focusTab(index + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusTab(index - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusTab(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusTab(tabs.length - 1);
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex ${nowrap ? "whitespace-nowrap" : "flex-wrap"} gap-1 p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900`}
    >
      {tabs.map((tab, index) => {
        const isSelected = tab.id === activeId;
        const Icon = tab.icon;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              tabRefs.current[index] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isSelected}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={`min-h-[44px] px-4 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400 ${
              isSelected
                ? "bg-white text-campus-navy border border-slate-200 dark:bg-slate-800 dark:text-sky-300 dark:border-slate-700"
                : "border border-transparent text-slate-600 hover:text-slate-900 hover:bg-white/60 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/60"
            }`}
          >
            {Icon ? <Icon className="w-4 h-4" aria-hidden="true" /> : null}
            <span>
              {tab.label}
              {tab.count !== undefined ? ` (${tab.count})` : null}
            </span>
            {tab.badge ? (
              <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded-full border border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                {tab.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
