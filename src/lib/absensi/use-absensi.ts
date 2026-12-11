"use client";

import { useCallback, useEffect, useState } from "react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import type { AbsensiAdminData, AbsensiKategori } from "@/types/absensi";

async function readJson<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body.error || `Permintaan gagal (HTTP ${res.status}).`);
  return body;
}

export interface PesertaFields {
  full_name: string;
  nipy: string;
  jabatan: string;
  kategori: AbsensiKategori;
  phone: string;
}

export interface ZonaFields {
  id?: string;
  nama: string;
  latitude: number;
  longitude: number;
  radius_m: number;
  is_active: boolean;
}

export interface SettingsFields {
  staf_batas_datang: string;
  staf_batas_pulang: string;
  libur_mingguan: number[];
  max_accuracy_m: number;
  foto_retensi_hari: number;
}

export type AbsensiMutation =
  | { action: "sync_dosen" }
  | ({ action: "add_peserta" } & PesertaFields)
  | ({ action: "update_peserta"; id: string; is_active: boolean } & PesertaFields)
  | { action: "rotate_link"; id: string }
  | { action: "verify_catatan"; id: string; decision: "disahkan" | "ditolak" }
  | ({ action: "save_zona" } & ZonaFields)
  | { action: "delete_zona"; id: string }
  | ({ action: "save_settings" } & SettingsFields);

export type MutationResult = { ok: true } | { ok: false; error: string };

export interface DateRange {
  from: string;
  to: string;
}

export function useAbsensi(range: DateRange | null) {
  const { notify, isLiveSupabase } = useSarpras();
  const [data, setData] = useState<AbsensiAdminData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const from = range?.from ?? "";
  const to = range?.to ?? "";

  const reload = useCallback(async () => {
    if (!isLiveSupabase) {
      setLoading(false);
      setError("Menu Absensi membutuhkan koneksi Supabase. Mode data seed tidak didukung.");
      return;
    }
    setLoading(true);
    try {
      const query = from ? `?from=${from}&to=${to || from}` : "";
      setData(await readJson<AbsensiAdminData>(await fetch(`/api/absensi/data${query}`, { cache: "no-store" })));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data absensi.");
    } finally {
      setLoading(false);
    }
  }, [from, isLiveSupabase, to]);

  useEffect(() => {
    void reload();
  }, [reload]);

  /** Error dikembalikan agar pemanggil bisa menampilkannya; sukses diberi notifikasi. */
  const mutate = useCallback(
    async (mutation: AbsensiMutation): Promise<MutationResult> => {
      setBusy(true);
      try {
        const res = await fetch("/api/absensi/mutate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(mutation),
        });
        const result = await readJson<{ message?: string }>(res);
        notify("success", "Absensi", result.message || "Perubahan disimpan.");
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

  return { data, loading, error, busy, reload, mutate };
}
