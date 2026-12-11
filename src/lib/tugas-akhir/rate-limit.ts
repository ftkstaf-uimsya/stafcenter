import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { TaError, toTaError } from "@/lib/tugas-akhir/server";

interface RateLimit {
  scope: string;
  limit: number;
  windowSeconds: number;
}

// Batas per IP dihitung per jaringan: mahasiswa di Wi-Fi kampus yang sama berbagi kuota.
export const RATE_LIMITS = {
  upload: { scope: "upload", limit: 300, windowSeconds: 3600 },
  submit: { scope: "submit", limit: 30, windowSeconds: 3600 },
  loginIp: { scope: "login-ip", limit: 30, windowSeconds: 900 },
  loginNim: { scope: "login-nim", limit: 10, windowSeconds: 900 },
} satisfies Record<string, RateLimit>;

export function clientIp(request: NextRequest): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() || request.headers.get("x-real-ip")?.trim() || "local"
  );
}

/** Nilai (IP atau NIM) di-hash agar tidak tersimpan apa adanya di database. */
function rateLimitKey(rule: RateLimit, value: string): string {
  return `${rule.scope}:${crypto.createHash("sha256").update(value).digest("hex")}`;
}

export async function enforceRateLimit(supabase: SupabaseClient, rule: RateLimit, value: string): Promise<void> {
  const { data, error } = await supabase.rpc("ta_hit_rate_limit", {
    p_key: rateLimitKey(rule, value),
    p_limit: rule.limit,
    p_window_seconds: rule.windowSeconds,
  });
  if (error) throw toTaError(error);
  if (data !== true) throw new TaError("Terlalu banyak percobaan. Tunggu beberapa saat lalu coba lagi.", 429);
}

/** Membatalkan hitungan enforceRateLimit, agar percobaan yang berhasil tidak memakan kuota. */
export async function releaseRateLimit(supabase: SupabaseClient, rule: RateLimit, value: string): Promise<void> {
  const { error } = await supabase.rpc("ta_release_rate_limit", {
    p_key: rateLimitKey(rule, value),
    p_window_seconds: rule.windowSeconds,
  });
  if (error) throw toTaError(error);
}
