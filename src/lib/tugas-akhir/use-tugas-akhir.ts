"use client";

import { useCallback, useEffect, useState } from "react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import { errorMessage, getJson, postForm, postJson } from "@/lib/tugas-akhir/api-client";
import type { StatusPendaftaran, TaImportSummary, TaMahasiswaInput, TugasAkhirData } from "@/types/tugas-akhir";

export type TaMutation =
  | { action: "create_mahasiswa"; data: TaMahasiswaInput }
  | { action: "update_mahasiswa"; id: string; data: TaMahasiswaInput }
  | { action: "delete_mahasiswa"; id: string }
  | {
      action: "set_status_pendaftaran";
      id: string;
      status: Exclude<StatusPendaftaran, "menunggu">;
      catatan: string;
    };

export type MutationResult = { ok: true } | { ok: false; error: string };
export type ImportPreview = { summary: TaImportSummary } | { error: string };

const NOTIFY_TITLE = "Tugas Akhir";

export function useTugasAkhir() {
  const { notify, isLiveSupabase, refreshFromSupabase } = useSarpras();
  const [data, setData] = useState<TugasAkhirData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!isLiveSupabase) {
      setLoading(false);
      setError("Menu Tugas Akhir membutuhkan koneksi Supabase. Mode data seed tidak didukung.");
      return;
    }
    setLoading(true);
    try {
      setData(await getJson<TugasAkhirData>("/api/tugas-akhir/data"));
      setError(null);
    } catch (err) {
      setError(errorMessage(err, "Gagal memuat data Tugas Akhir."));
    } finally {
      setLoading(false);
    }
  }, [isLiveSupabase]);

  useEffect(() => {
    void reload();
  }, [reload]);

  /** Galat dikembalikan agar ditampilkan di form; sukses diberi notifikasi dan menyegarkan badge sidebar. */
  const runWrite = useCallback(
    async (write: () => Promise<{ message: string }>): Promise<MutationResult> => {
      setBusy(true);
      try {
        const { message } = await write();
        notify("success", NOTIFY_TITLE, message);
        void refreshFromSupabase();
        await reload();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: errorMessage(err, "Perubahan gagal disimpan.") };
      } finally {
        setBusy(false);
      }
    },
    [notify, refreshFromSupabase, reload]
  );

  const mutate = useCallback(
    (mutation: TaMutation) => runWrite(() => postJson("/api/tugas-akhir/mutate", mutation)),
    [runWrite]
  );

  const commitImport = useCallback(
    (file: File) => runWrite(() => postForm("/api/tugas-akhir/import", importForm(file, "commit"))),
    [runWrite]
  );

  const previewImport = useCallback(async (file: File): Promise<ImportPreview> => {
    setBusy(true);
    try {
      return { summary: await postForm<TaImportSummary>("/api/tugas-akhir/import", importForm(file, "preview")) };
    } catch (err) {
      return { error: errorMessage(err, "Berkas gagal diperiksa.") };
    } finally {
      setBusy(false);
    }
  }, []);

  return { data, loading, error, busy, reload, mutate, previewImport, commitImport };
}

function importForm(file: File, mode: "preview" | "commit"): FormData {
  const form = new FormData();
  form.append("file", file);
  form.append("mode", mode);
  return form;
}
