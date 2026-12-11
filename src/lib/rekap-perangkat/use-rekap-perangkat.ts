"use client";

import { useCallback, useEffect, useState } from "react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import type { PerangkatDocType, PerangkatImportSummary, RekapPerangkatData } from "@/types/rekap-perangkat";

async function readJson<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body.error || `Permintaan gagal (HTTP ${res.status}).`);
  return body;
}

export type PerangkatMutation =
  | { action: "sync_from_jadwal"; period: string }
  | { action: "update_pengampu"; id: string; is_required: boolean; note: string }
  | { action: "mark_document"; id: string; doc_type: PerangkatDocType }
  | { action: "unmark_document"; id: string; doc_type: PerangkatDocType };

export type MutationResult = { ok: true } | { ok: false; error: string };

export interface ImportResult {
  summary?: PerangkatImportSummary;
  message?: string;
  error?: string;
}

const NOTIFY_TITLE = "Rekap Perangkat";

export function useRekapPerangkat() {
  const { notify, isLiveSupabase } = useSarpras();
  const [data, setData] = useState<RekapPerangkatData | null>(null);
  const [period, setPeriod] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!isLiveSupabase) {
      setLoading(false);
      setError("Menu Rekap Perangkat membutuhkan koneksi Supabase. Mode data seed tidak didukung.");
      return;
    }
    setLoading(true);
    try {
      const query = period ? `?period=${encodeURIComponent(period)}` : "";
      const res = await fetch(`/api/rekap-perangkat/data${query}`, { cache: "no-store" });
      setData(await readJson<RekapPerangkatData>(res));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat Rekap Perangkat.");
    } finally {
      setLoading(false);
    }
  }, [isLiveSupabase, period]);

  useEffect(() => {
    void reload();
  }, [reload]);

  /** Error dikembalikan agar pemanggil bisa menampilkannya; sukses diberi notifikasi. */
  const mutate = useCallback(
    async (mutation: PerangkatMutation): Promise<MutationResult> => {
      setBusy(true);
      try {
        const res = await fetch("/api/rekap-perangkat/mutate", {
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

  const uploadFile = useCallback(
    async (pengampuId: string, docType: PerangkatDocType, file: File): Promise<MutationResult> => {
      const form = new FormData();
      form.append("pengampu_id", pengampuId);
      form.append("doc_type", docType);
      form.append("file", file);
      setBusy(true);
      try {
        const res = await fetch("/api/rekap-perangkat/upload", { method: "POST", body: form });
        const result = await readJson<{ message?: string }>(res);
        notify("success", NOTIFY_TITLE, result.message || "Berkas tersimpan.");
        await reload();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : "Berkas gagal diunggah." };
      } finally {
        setBusy(false);
      }
    },
    [notify, reload]
  );

  const runImport = useCallback(
    async (file: File, importPeriod: string, mode: "preview" | "commit"): Promise<ImportResult> => {
      const form = new FormData();
      form.append("file", file);
      form.append("period", importPeriod);
      form.append("mode", mode);
      setBusy(true);
      try {
        const res = await fetch("/api/rekap-perangkat/import", { method: "POST", body: form });
        if (mode === "preview") return { summary: await readJson<PerangkatImportSummary>(res) };
        const result = await readJson<{ message: string }>(res);
        notify("success", "Impor Rekap Perangkat", result.message);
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

  return { data, loading, error, busy, reload, setPeriod, mutate, uploadFile, runImport };
}
