"use client";

import { useCallback, useEffect, useState } from "react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import type { JadwalData, ScheduleImportSummary, ScheduleInput } from "@/types/akademik";

interface ApiErrorBody {
  error?: string;
  canOverride?: boolean;
}

export class JadwalRequestError extends Error {
  constructor(
    message: string,
    readonly canOverride: boolean
  ) {
    super(message);
  }
}

async function readJson<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as T & ApiErrorBody;
  if (!res.ok) {
    throw new JadwalRequestError(body.error || `Permintaan gagal (HTTP ${res.status}).`, body.canOverride === true);
  }
  return body;
}

export type SaveScheduleResult = { ok: true } | { ok: false; error: string; canOverride: boolean };

export function useJadwal() {
  const { notify, isLiveSupabase, refreshFromSupabase } = useSarpras();
  const [data, setData] = useState<JadwalData | null>(null);
  const [period, setPeriod] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!isLiveSupabase) {
      setLoading(false);
      setError("Menu Jadwal Kuliah membutuhkan koneksi Supabase. Mode data seed tidak didukung.");
      return;
    }
    setLoading(true);
    try {
      const query = period ? `?period=${encodeURIComponent(period)}` : "";
      const res = await fetch(`/api/akademik/data${query}`, { cache: "no-store" });
      setData(await readJson<JadwalData>(res));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat jadwal kuliah.");
    } finally {
      setLoading(false);
    }
  }, [isLiveSupabase, period]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const saveSchedule = useCallback(
    async (id: string | null, input: ScheduleInput, allowConflict = false): Promise<SaveScheduleResult> => {
      setBusy(true);
      try {
        const res = await fetch("/api/akademik/mutate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "save_schedule", id: id ?? undefined, data: input, allowConflict }),
        });
        const result = await readJson<{ message?: string }>(res);
        notify("success", "Jadwal Kuliah", result.message || "Sesi disimpan.");
        await reload();
        return { ok: true };
      } catch (err) {
        const message = err instanceof Error ? err.message : "Sesi gagal disimpan.";
        return { ok: false, error: message, canOverride: err instanceof JadwalRequestError && err.canOverride };
      } finally {
        setBusy(false);
      }
    },
    [notify, reload]
  );

  const deleteSchedule = useCallback(
    async (id: string): Promise<boolean> => {
      setBusy(true);
      try {
        const res = await fetch("/api/akademik/mutate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "delete_schedule", id }),
        });
        const result = await readJson<{ message?: string }>(res);
        notify("success", "Jadwal Kuliah", result.message || "Sesi dihapus.");
        await reload();
        return true;
      } catch (err) {
        notify("error", "Jadwal Kuliah", err instanceof Error ? err.message : "Sesi gagal dihapus.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [notify, reload]
  );

  const runImport = useCallback(
    async (
      file: File,
      importPeriod: string,
      mode: "preview" | "commit"
    ): Promise<{ summary?: ScheduleImportSummary; message?: string; error?: string }> => {
      const form = new FormData();
      form.append("file", file);
      form.append("period", importPeriod);
      form.append("mode", mode);
      setBusy(true);
      try {
        const res = await fetch("/api/akademik/import", { method: "POST", body: form });
        if (mode === "preview") {
          return { summary: await readJson<ScheduleImportSummary>(res) };
        }
        const result = await readJson<{ message: string }>(res);
        notify("success", "Impor Jadwal", result.message);
        // Impor bisa menambah dosen, makul, kelas, dan ruang baru di Data Master.
        await refreshFromSupabase();
        if (data?.activePeriod === importPeriod) await reload();
        else setPeriod(importPeriod);
        return { message: result.message };
      } catch (err) {
        return { error: err instanceof Error ? err.message : "Impor gagal." };
      } finally {
        setBusy(false);
      }
    },
    [data?.activePeriod, notify, refreshFromSupabase, reload]
  );

  return { data, loading, error, busy, reload, setPeriod, saveSchedule, deleteSchedule, runImport };
}
