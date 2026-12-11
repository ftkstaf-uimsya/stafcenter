import React from "react";
import type { ConditionQuantities } from "@/types/inventaris-ftk";

const DATE_FORMAT = new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

/** "2026-12-03" → "03 Des 2026" (tanggal tanpa jam, jadi tidak digeser zona waktu). */
export function formatCheckedOn(value: string): string {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? value : DATE_FORMAT.format(date);
}

/** Tanggal hari ini di WIB dalam format YYYY-MM-DD. */
export function todayJakarta(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

export function ConditionCells({ item }: { item: ConditionQuantities }) {
  return (
    <span className="inline-flex flex-wrap gap-x-2 gap-y-0.5 font-mono text-xs">
      <span className="text-emerald-800 dark:text-emerald-300" title="Baik">B {item.good_qty}</span>
      <span className="text-amber-800 dark:text-amber-300" title="Rusak ringan">RR {item.minor_damage_qty}</span>
      <span className="text-red-800 dark:text-red-300" title="Rusak berat">RB {item.major_damage_qty}</span>
    </span>
  );
}

export function FormError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="p-3 rounded-lg border border-red-600 bg-red-50 dark:bg-red-950 text-xs font-medium text-red-900 dark:text-red-200"
    >
      {message}
    </div>
  );
}

export function TextArea({
  id,
  label,
  value,
  onChange,
  rows = 3,
  maxLength,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  maxLength?: number;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-slate-900 dark:text-slate-100">
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        value={value}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3.5 py-2 text-sm rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-400 dark:border-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
      />
    </div>
  );
}

export function StatCard({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <p className="text-xs font-medium text-slate-600 dark:text-slate-400">{label}</p>
      <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100">{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{hint}</p> : null}
    </div>
  );
}

export function SectionCard({ title, actions, children }: { title: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{title}</h2>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}
