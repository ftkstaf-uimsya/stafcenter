"use client";

import { useCallback, useEffect, useState } from "react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import { errorMessage, getJson } from "@/lib/tugas-akhir/api-client";
import type { HelpSettings } from "@/types/sarpras";

export const HELP_SETTINGS_URL = "/api/bantuan/settings";

export function useHelpSettings() {
  const { isLiveSupabase } = useSarpras();
  const [settings, setSettings] = useState<HelpSettings | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!isLiveSupabase) {
      setError(
        "Kontak bantuan membutuhkan koneksi Supabase. Mode data seed tidak didukung."
      );
      return;
    }
    setError(null);
    try {
      const body = await getJson<{ settings: HelpSettings }>(HELP_SETTINGS_URL);
      setSettings(body.settings);
    } catch (err) {
      setError(errorMessage(err, "Gagal memuat kontak bantuan."));
    }
  }, [isLiveSupabase]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { settings, error, reload, setSettings };
}
