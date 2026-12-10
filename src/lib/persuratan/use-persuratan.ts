"use client";

import { useCallback, useEffect, useState } from "react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import type { PersuratanData } from "@/types/persuratan";

export interface UploadedFileInfo {
  path: string;
  name: string;
  mime: string;
  sha256: string;
}

export interface ParsedExcel {
  sheetName: string;
  headers: string[];
  rows: Record<string, string>[];
}

async function readJson<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(body.error || `Permintaan gagal (HTTP ${res.status}).`);
  }
  return body;
}

export function usePersuratan() {
  const { notify, isLiveSupabase } = useSarpras();
  const [data, setData] = useState<PersuratanData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!isLiveSupabase) {
      setLoading(false);
      setError("Menu Persuratan membutuhkan koneksi Supabase. Mode data seed tidak didukung.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/persuratan/data", { cache: "no-store" });
      setData(await readJson<PersuratanData>(res));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data persuratan.");
    } finally {
      setLoading(false);
    }
  }, [isLiveSupabase]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Mengembalikan true bila berhasil agar form bisa menutup modal; pesan error sudah ditampilkan lewat toast.
  const mutate = useCallback(
    async (body: Record<string, unknown>): Promise<boolean> => {
      setBusy(true);
      try {
        const res = await fetch("/api/persuratan/mutate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const result = await readJson<{ message?: string }>(res);
        notify("success", "Persuratan", result.message || "Perubahan disimpan.");
        await reload();
        return true;
      } catch (err) {
        notify("error", "Persuratan", err instanceof Error ? err.message : "Aksi gagal.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [notify, reload]
  );

  const uploadFile = useCallback(
    async (purpose: "surat" | "kop", file: File): Promise<UploadedFileInfo | null> => {
      const form = new FormData();
      form.append("purpose", purpose);
      form.append("file", file);
      try {
        const res = await fetch("/api/persuratan/upload", { method: "POST", body: form });
        return await readJson<UploadedFileInfo>(res);
      } catch (err) {
        notify("error", "Unggah Berkas", err instanceof Error ? err.message : "Unggah gagal.");
        return null;
      }
    },
    [notify]
  );

  const parseExcel = useCallback(
    async (file: File): Promise<ParsedExcel | null> => {
      const form = new FormData();
      form.append("file", file);
      try {
        const res = await fetch("/api/persuratan/parse-excel", { method: "POST", body: form });
        return await readJson<ParsedExcel>(res);
      } catch (err) {
        notify("error", "Baca Excel", err instanceof Error ? err.message : "Excel gagal dibaca.");
        return null;
      }
    },
    [notify]
  );

  return { data, loading, error, busy, reload, mutate, uploadFile, parseExcel };
}
