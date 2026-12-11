"use client";

import React, { useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorStateView, LoadingStateView } from "@/components/ui/data-states";
import { Modal } from "@/components/ui/modal";
import {
  MAX_SHORTCUTS,
  availableShortcuts,
  resolveShortcuts,
  type ShortcutId,
} from "@/lib/beranda/shortcuts";
import { SHORTCUTS_URL, useShortcuts, type ShortcutsResponse } from "@/lib/beranda/use-shortcuts";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import { errorMessage, putJson } from "@/lib/tugas-akhir/api-client";

interface ShortcutSettingsModalProps {
  onClose: () => void;
  onSaved?: (shortcutIds: string[]) => void;
}

/** Dipasang hanya saat dibuka, sehingga pilihan selalu memuat nilai terbaru dari server. */
export function ShortcutSettingsModal({ onClose, onSaved }: ShortcutSettingsModalProps) {
  const { shortcutIds, error, reload } = useShortcuts();

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Atur Pintasan Beranda"
      description={`Pilih paling banyak ${MAX_SHORTCUTS} halaman untuk tampil langsung di Beranda.`}
    >
      {error ? (
        <ErrorStateView
          title="Pintasan Tidak Dapat Dibuka"
          description={error}
          onRetry={() => void reload()}
        />
      ) : shortcutIds ? (
        <ShortcutSettingsForm initial={shortcutIds} onClose={onClose} onSaved={onSaved} />
      ) : (
        <LoadingStateView message="Memuat pintasan..." />
      )}
    </Modal>
  );
}

function ShortcutSettingsForm({
  initial,
  onClose,
  onSaved,
}: ShortcutSettingsModalProps & { initial: string[] }) {
  const { canAccessPage, notify } = useSarpras();
  const [selectedIds, setSelectedIds] = useState<ShortcutId[]>(() =>
    resolveShortcuts(initial, canAccessPage).map(({ id }) => id)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const available = availableShortcuts(canAccessPage);
  const selected = resolveShortcuts(selectedIds, canAccessPage);
  const isFull = selectedIds.length >= MAX_SHORTCUTS;

  const toggle = (id: ShortcutId) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));

  const moveUp = (index: number) =>
    setSelectedIds((prev) => [
      ...prev.slice(0, index - 1),
      prev[index],
      prev[index - 1],
      ...prev.slice(index + 1),
    ]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const body = await putJson<ShortcutsResponse>(SHORTCUTS_URL, { shortcuts: selectedIds });
      onSaved?.(body.shortcuts);
      notify("success", "Pintasan Beranda", "Pintasan diperbarui.");
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Gagal menyimpan pintasan."));
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <fieldset>
        <legend className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Halaman{" "}
          <span className="font-mono text-slate-600 dark:text-slate-400" aria-live="polite">
            {selectedIds.length}/{MAX_SHORTCUTS}
          </span>
        </legend>
        {available.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Akun ini belum punya izin ke halaman yang bisa dijadikan pintasan.
          </p>
        ) : null}
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {available.map(({ id, label, icon: Icon }) => {
            const isSelected = selectedIds.includes(id);
            const isDisabled = isFull && !isSelected;
            return (
              <label
                key={id}
                className={`min-h-[48px] px-3 py-2 flex items-center gap-3 rounded-lg border text-sm font-medium text-slate-900 dark:text-slate-100 ${
                  isSelected
                    ? "border-campus-navy bg-campus-navySoft dark:border-sky-500 dark:bg-sky-950/40"
                    : "border-slate-300 dark:border-slate-700"
                } ${isDisabled ? "opacity-50" : "cursor-pointer"}`}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  disabled={isDisabled}
                  onChange={() => toggle(id)}
                  className="w-5 h-5 shrink-0 accent-campus-navy dark:accent-sky-500"
                />
                <Icon className="w-5 h-5 shrink-0 text-campus-navy dark:text-sky-400" aria-hidden="true" />
                {label}
              </label>
            );
          })}
        </div>
      </fieldset>

      {selected.length > 1 ? (
        <div>
          <h3 id="urutan-pintasan" className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Urutan
          </h3>
          <ol
            aria-labelledby="urutan-pintasan"
            className="mt-2 rounded-lg border border-slate-200 divide-y divide-slate-200 dark:border-slate-800 dark:divide-slate-800"
          >
            {selected.map(({ id, label }, index) => (
              <li key={id} className="pl-3 pr-1 py-1 flex items-center gap-2 text-sm text-slate-900 dark:text-slate-100">
                <span className="font-mono text-slate-600 dark:text-slate-400">{index + 1}.</span>
                <span className="flex-1">{label}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={index === 0}
                  onClick={() => moveUp(index)}
                  aria-label={`Naikkan ${label}`}
                >
                  <ArrowUp className="w-4 h-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={index === selected.length - 1}
                  onClick={() => moveUp(index + 1)}
                  aria-label={`Turunkan ${label}`}
                >
                  <ArrowDown className="w-4 h-4" aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          Batal
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Menyimpan..." : "Simpan"}
        </Button>
      </div>
    </form>
  );
}
