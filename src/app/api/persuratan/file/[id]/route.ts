import { NextRequest, NextResponse } from "next/server";
import {
  errorResponseBody,
  hasAnyPersuratanAccess,
  PERSURATAN_BUCKET,
  PersuratanError,
  requirePersuratanContext,
  SIGNED_URL_TTL_SECONDS,
  toPersuratanError,
} from "@/lib/persuratan/server";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { session, supabase } = await requirePersuratanContext();
    if (!hasAnyPersuratanAccess(session)) {
      throw new PersuratanError("Akun Anda tidak memiliki akses ke berkas surat.", 403);
    }
    const { id } = await context.params;
    const variant = request.nextUrl.searchParams.get("variant") === "original" ? "original" : "final";

    const { data, error } = await supabase
      .from("surat_dokumen")
      .select("file_path, signed_file_path")
      .eq("id", id)
      .maybeSingle();
    if (error) throw toPersuratanError(error);
    if (!data) throw new PersuratanError("Surat tidak ditemukan.", 404);

    const path =
      variant === "final" && data.signed_file_path ? data.signed_file_path : data.file_path;
    if (!path) throw new PersuratanError("Surat ini tidak memiliki berkas unggahan.", 404);

    const { data: signed, error: signError } = await supabase.storage
      .from(PERSURATAN_BUCKET)
      .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
    if (signError || !signed) {
      throw new PersuratanError("Gagal membuat tautan berkas surat.", 500);
    }
    return NextResponse.redirect(signed.signedUrl, 302);
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
