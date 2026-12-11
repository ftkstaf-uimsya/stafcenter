import { NextRequest, NextResponse } from "next/server";
import type { BerkasMap } from "@/lib/tugas-akhir/data";
import { isSyaratKey } from "@/lib/tugas-akhir/requirements";
import {
  SIGNED_URL_TTL_SECONDS,
  TA_BUCKET,
  TaError,
  errorResponseBody,
  requireTaContext,
  requireUuid,
  toTaError,
} from "@/lib/tugas-akhir/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { supabase } = await requireTaContext("ta-pendaftaran");
    const id = requireUuid((await context.params).id, "Pendaftaran");
    const key = request.nextUrl.searchParams.get("key");
    if (!isSyaratKey(key)) throw new TaError("Jenis berkas tidak dikenal.", 400);

    const { data, error } = await supabase.from("ta_pendaftaran").select("berkas").eq("id", id).maybeSingle();
    if (error) throw toTaError(error);
    const file = (data?.berkas as BerkasMap | undefined)?.[key];
    if (!file) throw new TaError("Berkas tidak ditemukan.", 404);

    const signed = await supabase.storage.from(TA_BUCKET).createSignedUrl(file.path, SIGNED_URL_TTL_SECONDS);
    if (signed.error) throw new TaError("Gagal membuat tautan berkas.", 500);
    return NextResponse.redirect(signed.data.signedUrl, 302);
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
