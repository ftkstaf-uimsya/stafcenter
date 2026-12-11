import { NextRequest, NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/auth/session";
import { matchesFileSignature } from "@/lib/media/file-signature";
import { findDokumen, findPengampu } from "@/lib/rekap-perangkat/data";
import {
  DOC_LABELS,
  FILE_TOO_LARGE_MESSAGE,
  MAX_PERANGKAT_FILE_BYTES,
  PERANGKAT_FILE_MIME,
  isDocType,
  perangkatFileExtension,
} from "@/lib/rekap-perangkat/perangkat";
import {
  PERANGKAT_BUCKET,
  PerangkatError,
  errorResponseBody,
  requirePerangkatContext,
  requireUuid,
  toPerangkatError,
  todayJakarta,
} from "@/lib/rekap-perangkat/server";

export const dynamic = "force-dynamic";

/** Unggah atau ganti berkas satu dokumen; dokumen otomatis tercatat terkumpul. */
export async function POST(request: NextRequest) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.error }, { status: 403 });
  }

  try {
    const { session, supabase } = await requirePerangkatContext();
    const form = await request.formData();
    const pengampuId = requireUuid(form.get("pengampu_id"), "Baris rekap");
    const docType = form.get("doc_type");
    const file = form.get("file");

    if (!isDocType(docType)) throw new PerangkatError("Jenis dokumen tidak dikenal.", 400);
    if (!(file instanceof File) || file.size === 0) throw new PerangkatError("Berkas belum dipilih.", 400);
    if (file.size > MAX_PERANGKAT_FILE_BYTES) throw new PerangkatError(FILE_TOO_LARGE_MESSAGE, 400);
    const ext = perangkatFileExtension(file.name);
    if (!ext) throw new PerangkatError("Berkas wajib berformat PDF, DOC, atau DOCX.", 400);

    // Jenis berkas ditentukan dari ekstensi lalu dibuktikan dari isinya; MIME dari browser tidak dipercaya.
    const mime = PERANGKAT_FILE_MIME[ext];
    const buffer = Buffer.from(await file.arrayBuffer());
    if (!matchesFileSignature(buffer, mime)) {
      throw new PerangkatError("Isi berkas tidak cocok dengan jenis filenya. Simpan ulang dari Word/PDF lalu unggah lagi.", 400);
    }

    const pengampu = await findPengampu(supabase, pengampuId);
    const previous = await findDokumen(supabase, pengampuId, docType);
    const path = `${pengampu.academic_period.replace(/\//g, "-")}/${pengampu.prodi}/${crypto.randomUUID()}.${ext}`;

    const upload = await supabase.storage.from(PERANGKAT_BUCKET).upload(path, buffer, { contentType: mime, upsert: false });
    if (upload.error) {
      throw new PerangkatError(
        `Gagal mengunggah berkas: ${upload.error.message}. Pastikan migrasi 019_rekap_perangkat.sql sudah dijalankan (bucket perangkat-files).`,
        500
      );
    }

    const { error } = await supabase.from("perangkat_dokumen").upsert(
      {
        pengampu_id: pengampuId,
        doc_type: docType,
        file_path: path,
        file_name: file.name.slice(0, 240),
        file_mime: mime,
        file_size: file.size,
        submitted_on: todayJakarta(),
        recorded_by: session.fullName,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "pengampu_id,doc_type" }
    );
    if (error) {
      await supabase.storage.from(PERANGKAT_BUCKET).remove([path]);
      throw toPerangkatError(error);
    }

    let message = `Berkas ${DOC_LABELS[docType]} tersimpan.`;
    if (previous?.file_path) {
      const removal = await supabase.storage.from(PERANGKAT_BUCKET).remove([previous.file_path]);
      if (removal.error) message += ` Berkas lama gagal dihapus dari penyimpanan: ${removal.error.message}`;
    }
    return NextResponse.json({ message }, { status: 201 });
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
