"use client";

import { useCallback, useEffect, useState } from "react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import type { InventarisFtkData, InventarisImportSummary } from "@/types/inventaris-ftk";

async function readJson<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body.error || `Permintaan gagal (HTTP ${res.status}).`);
  return body;
}

export type InventarisMutation =
  | { action: "save_room_inventory"; data: { room_id: string; counts: unknown[]; note: string } }
  | { action: "save_condition_log"; id?: string; data: unknown }
  | { action: "delete_condition_log"; id: string }
  | { action: "save_office_item"; id?: string; data: unknown }
  | { action: "delete_office_item"; id: string };

export type MutationResult = { ok: true } | { ok: false; error: string };

export interface ImportResult {
  summary?: InventarisImportSummary;
  message?: string;
  error?: string;
}

const NOTIFY_TITLE = "Inventaris FTK";

export function useInventarisFtk() {
  const { notify, isLiveSupabase } = useSarpras();
  const [data, setData] = useState<InventarisFtkData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!isLiveSupabase) {
      setLoading(false);
      setError("Menu Inventaris FTK membutuhkan koneksi Supabase. Mode data seed tidak didukung.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/inventaris-ftk/data", { cache: "no-store" });
      setData(await readJson<InventarisFtkData>(res));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat Inventaris FTK.");
    } finally {
      setLoading(false);
    }
  }, [isLiveSupabase]);

  useEffect(() => {
    void reload();
  }, [reload]);

  /** Error dikembalikan agar form bisa menampilkannya; sukses diberi notifikasi. */
  const mutate = useCallback(
    async (mutation: InventarisMutation): Promise<MutationResult> => {
      setBusy(true);
      try {
        const res = await fetch("/api/inventaris-ftk/mutate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(mutation),
        });
        const result = await readJson<{ message?: string }>(res);
        notify("success", NOTIFY_TITLE, result.message || "Perubahan disimpan.");
        await reload();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : "Perubahan gagal disimpan." };
      } finally {
        setBusy(false);
      }
    },
    [notify, reload]
  );

  const runImport = useCallback(
    async (file: File, mode: "preview" | "commit", overwrite: boolean): Promise<ImportResult> => {
      const form = new FormData();
      form.append("file", file);
      form.append("mode", mode);
      form.append("overwrite", overwrite ? "1" : "0");
      setBusy(true);
      try {
        const res = await fetch("/api/inventaris-ftk/import", { method: "POST", body: form });
        if (mode === "preview") return { summary: await readJson<InventarisImportSummary>(res) };
        const result = await readJson<{ message: string }>(res);
        notify("success", "Impor Inventaris FTK", result.message);
        await reload();
        return { message: result.message };
      } catch (err) {
        return { error: err instanceof Error ? err.message : "Impor gagal." };
      } finally {
        setBusy(false);
      }
    },
    [notify, reload]
  );

  return { data, loading, error, busy, reload, mutate, runImport };
}
