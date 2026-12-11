import { NextRequest, NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/auth/session";
import { RATE_LIMITS, clientIp, enforceRateLimit } from "@/lib/tugas-akhir/rate-limit";
import { parseRegistration, submitRegistration } from "@/lib/tugas-akhir/registration";
import { publicErrorResponseBody, requireSupabase } from "@/lib/tugas-akhir/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403 });

  try {
    const registration = parseRegistration(await request.json().catch(() => null));
    const supabase = requireSupabase();
    await enforceRateLimit(supabase, RATE_LIMITS.submit, clientIp(request));
    await submitRegistration(supabase, registration);
    return NextResponse.json({ message: "Pendaftaran terkirim." }, { status: 201 });
  } catch (error) {
    const { body, status } = publicErrorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
