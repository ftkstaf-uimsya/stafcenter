"use client";

import { useEffect, useState } from "react";

/** `null` sampai halaman aktif di browser, agar HTML dari server tidak memuat jam saat build. */
export function useNow(): Date | null {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  return now;
}
