"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { matchesFlexibleQuery } from "@/lib/search-normalize";

export interface MultiSelectOption {
  value: string;
  label: string;
}

interface MultiSelectProps {
  label: string;
  options: MultiSelectOption[];
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  emptyText?: string;
  /** Jumlah label terpilih yang ditulis di kotak sebelum diringkas menjadi "+N". */
  maxVisibleLabels?: number;
}

export function MultiSelect({
  label,
  options,
  value,
  onChange,
  placeholder = "Pilih...",
  emptyText = "Tidak ada pilihan yang cocok",
  maxVisibleLabels = 2,
}: MultiSelectProps) {
  const id = useId();
  const listId = `${id}-list`;
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  const selectedSet = useMemo(() => new Set(value), [value]);
  const visibleOptions = useMemo(
    () => (query.trim() ? options.filter((o) => matchesFlexibleQuery(o.label, query)) : options),
    [options, query]
  );

  const selectedLabels = options.filter((o) => selectedSet.has(o.value)).map((o) => o.label);
  const summary =
    selectedLabels.length === 0
      ? ""
      : selectedLabels.length <= maxVisibleLabels
        ? selectedLabels.join(", ")
        : `${selectedLabels.slice(0, maxVisibleLabels).join(", ")} +${selectedLabels.length - maxVisibleLabels}`;

  // Urutan hasil mengikuti urutan opsi, bukan urutan klik, agar tampilan stabil.
  const toggle = (optionValue: string) => {
    const next = new Set(selectedSet);
    if (next.has(optionValue)) next.delete(optionValue);
    else next.add(optionValue);
    onChange(options.filter((o) => next.has(o.value)).map((o) => o.value));
  };

  const linkButton =
    "min-h-[36px] px-2 text-xs font-semibold rounded-md text-campus-navy hover:bg-campus-navySoft dark:text-sky-300 dark:hover:bg-sky-950/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400";

  return (
    <div ref={containerRef} className="relative w-full space-y-1.5">
      <span id={`${id}-label`} className="block text-sm font-medium text-slate-900 dark:text-slate-100">
        {label}
      </span>
      <button
        type="button"
        aria-labelledby={`${id}-label`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-[44px] px-3.5 py-2 flex items-center justify-between gap-2 text-left text-sm rounded-lg border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
      >
        <span className={`truncate ${summary ? "" : "text-slate-500 dark:text-slate-400"}`}>
          {summary || placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 text-slate-600 dark:text-slate-400 transition-transform duration-150 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div className="absolute left-0 right-0 z-40 mt-1 min-w-[220px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl">
          <div className="p-2 border-b border-slate-200 dark:border-slate-800 space-y-1.5">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ketik untuk mencari..."
              aria-label={`Cari ${label.toLowerCase()}`}
              autoFocus
              className="w-full min-h-[40px] px-3 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-600 dark:text-slate-400">{value.length} dipilih</span>
              <div className="flex gap-1">
                <button
                  type="button"
                  className={linkButton}
                  onClick={() => onChange(options.map((o) => o.value))}
                >
                  Pilih Semua
                </button>
                <button type="button" className={linkButton} onClick={() => onChange([])}>
                  Kosongkan
                </button>
              </div>
            </div>
          </div>
          <ul
            id={listId}
            role="listbox"
            aria-multiselectable="true"
            aria-labelledby={`${id}-label`}
            className="max-h-64 overflow-y-auto p-1"
          >
            {visibleOptions.length === 0 ? (
              <li className="px-3 py-2.5 text-xs text-slate-600 dark:text-slate-400">{emptyText}</li>
            ) : (
              visibleOptions.map((option) => {
                const checked = selectedSet.has(option.value);
                return (
                  <li
                    key={option.value}
                    role="option"
                    aria-selected={checked}
                    tabIndex={0}
                    onClick={() => toggle(option.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggle(option.value);
                      }
                    }}
                    className="min-h-[40px] px-3 flex items-center gap-2.5 rounded-md text-sm cursor-pointer text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
                  >
                    <span
                      className={`w-4 h-4 shrink-0 inline-flex items-center justify-center rounded border ${
                        checked
                          ? "border-campus-navy bg-campus-navy text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950"
                          : "border-slate-400 dark:border-slate-600"
                      }`}
                      aria-hidden="true"
                    >
                      {checked ? <Check className="w-3 h-3" /> : null}
                    </span>
                    <span className="truncate">{option.label}</span>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
