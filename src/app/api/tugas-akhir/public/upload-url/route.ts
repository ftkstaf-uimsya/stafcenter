import { NextRequest, NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/auth/session";
import { RATE_LIMITS, clientIp, enforceRateLimit } from "@/lib/tugas-akhir/rate-limit";
import { newTmpPath } from "@/lib/tugas-akhir/registration";
import { BERKAS_INVALID_MESSAGE, isSyaratKey, isValidBerkas } from "@/lib/tugas-akhir/requirements";
import { TA_BUCKET, TaError, publicErrorResponseBody, requireSupabase } from "@/lib/tugas-akhir/server";

export const dynamic = "force-dynamic";

/** Berkas diunggah langsung dari browser ke Storage karena 10 MB melebihi batas body fungsi Vercel. */
export async function POST(request: NextRequest) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403 });

  try {
    const body = (await request.json().catch(() => ({}))) as { key?: unknown; name?: unknown; size?: unknown };
    if (!isSyaratKey(body.key)) throw new TaError("Jenis berkas tidak dikenal.", 400);
    if (typeof body.name !== "string" || typeof body.size !== "number" || !isValidBerkas(body.name, body.size)) {
      throw new TaError(BERKAS_INVALID_MESSAGE, 400);
    }
    const supabase = requireSupabase();
    await enforceRateLimit(supabase, RATE_LIMITS.upload, clientIp(request));

    const path = newTmpPath();
    const { data, error } = await supabase.storage.from(TA_BUCKET).createSignedUploadUrl(path);
    if (error) throw new TaError(`Gagal menyiapkan unggahan: ${error.message}`, 500);
    return NextResponse.json({ path, url: data.signedUrl });
  } catch (error) {
    const { body, status } = publicErrorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
