import { NextRequest, NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/auth/session";
import { RATE_LIMITS, clientIp, enforceRateLimit, releaseRateLimit } from "@/lib/tugas-akhir/rate-limit";
import { TaError, publicErrorResponseBody, requireSupabase, toTaError } from "@/lib/tugas-akhir/server";
import { startStudentSession } from "@/lib/tugas-akhir/student-session";

export const dynamic = "force-dynamic";

const normalize = (value: unknown) => (typeof value === "string" ? value.trim().toUpperCase() : "");

export async function POST(request: NextRequest) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403 });

  try {
    const body = (await request.json().catch(() => ({}))) as { nim?: unknown; nis?: unknown };
    const nim = normalize(body.nim);
    const nis = normalize(body.nis);
    const supabase = requireSupabase();
    const ip = clientIp(request);
    // Dihitung dulu lalu dibatalkan bila berhasil: cek-baru-catat bisa ditembus tebakan serentak.
    await enforceRateLimit(supabase, RATE_LIMITS.loginIp, ip);
    await enforceRateLimit(supabase, RATE_LIMITS.loginNim, nim);

    const { data, error } = await supabase
      .from("ta_mahasiswa")
      .select("id")
      .eq("nim", nim)
      .eq("nis", nis)
      .maybeSingle();
    if (error) throw toTaError(error);
    // Pesan seragam: tidak membocorkan NIM mana yang terdaftar.
    if (!data) throw new TaError("NIM atau NIS tidak cocok.", 401);
    await Promise.all([
      releaseRateLimit(supabase, RATE_LIMITS.loginIp, ip),
      releaseRateLimit(supabase, RATE_LIMITS.loginNim, nim),
    ]);
    await startStudentSession(data.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const { body, status } = publicErrorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
