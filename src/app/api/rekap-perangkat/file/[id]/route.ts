import { NextRequest, NextResponse } from "next/server";
import {
  PERANGKAT_BUCKET,
  PerangkatError,
  SIGNED_URL_TTL_SECONDS,
  errorResponseBody,
  requirePerangkatContext,
  requireUuid,
  toPerangkatError,
} from "@/lib/rekap-perangkat/server";

export const dynamic = "force-dynamic";

/** PDF dibuka di tab baru; DOC/DOCX selalu diunduh karena browser tidak bisa menampilkannya. */
export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { supabase } = await requirePerangkatContext();
    const id = requireUuid((await context.params).id, "Dokumen");

    const { data, error } = await supabase
      .from("perangkat_dokumen")
      .select("file_path, file_name, file_mime")
      .eq("id", id)
      .maybeSingle();
    if (error) throw toPerangkatError(error);
    if (!data?.file_path) throw new PerangkatError("Dokumen ini tidak memiliki berkas unggahan.", 404);

    const download = data.file_mime === "application/pdf" ? false : data.file_name || true;
    const { data: signed, error: signError } = await supabase.storage
      .from(PERANGKAT_BUCKET)
      .createSignedUrl(data.file_path, SIGNED_URL_TTL_SECONDS, { download });
    if (signError || !signed) throw new PerangkatError("Gagal membuat tautan berkas.", 500);
    return NextResponse.redirect(signed.signedUrl, 302);
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
