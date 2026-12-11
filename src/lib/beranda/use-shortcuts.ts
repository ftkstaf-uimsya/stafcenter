"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage, getJson } from "@/lib/tugas-akhir/api-client";

export const SHORTCUTS_URL = "/api/beranda/shortcuts";

export interface ShortcutsResponse {
  shortcuts: string[];
}

export function useShortcuts() {
  const [shortcutIds, setShortcutIds] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const body = await getJson<ShortcutsResponse>(SHORTCUTS_URL);
      setShortcutIds(body.shortcuts);
    } catch (err) {
      setError(errorMessage(err, "Gagal memuat pintasan."));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { shortcutIds, error, reload, setShortcutIds };
}
