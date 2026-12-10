import { formatNomorSurat, formatNoUrut, getYearFromIsoDate } from "@/lib/persuratan/numbering";
import { stampQrIntoPdf } from "@/lib/persuratan/pdf-stamp";
import {
  getLinkedOfficialId,
  PERSURATAN_BUCKET,
  type PersuratanContext,
  PersuratanError,
  requirePage,
  sha256Hex,
  toPersuratanError,
} from "@/lib/persuratan/server";
import { canTransition, getTransitionError } from "@/lib/persuratan/status";
import { assertUuid, readIdList } from "@/lib/persuratan/validate";
import { buildCanonicalSuratString, buildVerificationUrl } from "@/lib/persuratan/verification";
import { getSubmitBlocker } from "@/lib/persuratan/actions/surat";
import type { SuratBatch, SuratDokumen, SuratKlasifikasi } from "@/types/persuratan";

interface SignerSnapshot {
  full_name: string;
  position_title: string;
  id_label: string | null;
  id_number: string | null;
}

// Hanya akun yang ditautkan ke pejabat penandatangan surat itu yang boleh memutuskan; Master Admin pun tidak.
async function requireSignerOfficialId(ctx: PersuratanContext): Promise<string> {
  requirePage(ctx.session, "persuratan-ttd");
  const officialId = await getLinkedOfficialId(ctx.supabase, ctx.session.id);
  if (!officialId) {
    throw new PersuratanError(
      "Akun Anda belum ditautkan ke data pejabat. Minta Master Admin menautkannya di Template & Penomoran > Penandatangan.",
      403
    );
  }
  return officialId;
}

async function loadSuratForSigner(
  ctx: PersuratanContext,
  id: string,
  officialId: string
): Promise<SuratDokumen> {
  const { data, error } = await ctx.supabase
    .from("surat_dokumen")
    .select("*")
    .eq("id", id)
    .eq("jenis", "keluar")
    .maybeSingle();
  if (error) throw toPersuratanError(error);
  if (!data) throw new PersuratanError("Surat tidak ditemukan.", 404);
  const surat = data as SuratDokumen;
  if (surat.signer_official_id !== officialId) {
    throw new PersuratanError("Surat ini ditujukan untuk ditandatangani pejabat lain.", 403);
  }
  return surat;
}

async function buildSignedContent(
  ctx: PersuratanContext,
  surat: SuratDokumen,
  verificationUrl: string
): Promise<{ content: string; signedFilePath: string | null }> {
  if (surat.source_mode === "in_app") {
    return { content: surat.content_body, signedFilePath: null };
  }
  if (!surat.file_path) {
    throw new PersuratanError("Berkas PDF surat tidak ditemukan.", 400);
  }
  const { data: original, error } = await ctx.supabase.storage
    .from(PERSURATAN_BUCKET)
    .download(surat.file_path);
  if (error || !original) {
    throw new PersuratanError("Gagal membaca berkas PDF surat dari penyimpanan.", 500);
  }
  const originalBytes = new Uint8Array(await original.arrayBuffer());
  if (surat.file_sha256 && sha256Hex(originalBytes) !== surat.file_sha256) {
    throw new PersuratanError(
      "Berkas PDF berubah sejak diunggah. Unggah ulang berkas sebelum disetujui.",
      409
    );
  }
  let stamped: Uint8Array;
  try {
    stamped = await stampQrIntoPdf(
      originalBytes,
      verificationUrl,
      surat.verification_token,
      surat.qr_position
    );
  } catch {
    throw new PersuratanError(
      "PDF tidak dapat dibubuhi QR (mungkin terenkripsi atau rusak). Ekspor ulang PDF dari Word.",
      400
    );
  }
  const signedFilePath = `surat-terbit/${surat.id}.pdf`;
  const { error: uploadError } = await ctx.supabase.storage
    .from(PERSURATAN_BUCKET)
    .upload(signedFilePath, stamped, { contentType: "application/pdf", upsert: true });
  if (uploadError) {
    throw new PersuratanError("Gagal menyimpan PDF bertanda QR.", 500);
  }
  return { content: `file:${sha256Hex(stamped)}`, signedFilePath };
}

async function approveOne(
  ctx: PersuratanContext,
  id: string,
  officialId: string,
  origin: string,
  signer: SignerSnapshot,
  defaultFormat: string
): Promise<string> {
  const surat = await loadSuratForSigner(ctx, id, officialId);
  if (!canTransition(surat.status, "approve")) {
    throw new PersuratanError(getTransitionError("approve"), 409);
  }
  const blocker = getSubmitBlocker(surat);
  if (blocker) throw new PersuratanError(`Surat belum lengkap: ${blocker}.`, 400);

  const { data: klasData, error: klasError } = await ctx.supabase
    .from("surat_klasifikasi")
    .select("*")
    .eq("id", surat.klasifikasi_id)
    .maybeSingle();
  if (klasError) throw toPersuratanError(klasError);
  if (!klasData) throw new PersuratanError("Klasifikasi surat tidak ditemukan.", 400);
  const klasifikasi = klasData as SuratKlasifikasi;

  let nomorInduk: number;
  let nomorSub: number | null = null;
  if (surat.batch_id) {
    const { data: batchData, error: batchError } = await ctx.supabase
      .from("surat_batch")
      .select("*")
      .eq("id", surat.batch_id)
      .single();
    if (batchError) throw toPersuratanError(batchError);
    nomorInduk = (batchData as SuratBatch).nomor_induk;
    nomorSub = surat.nomor_sub;
  } else {
    const { data: counter, error: counterError } = await ctx.supabase.rpc("next_surat_counter", {
      p_scope: "keluar",
      p_tahun: getYearFromIsoDate(surat.tanggal_surat),
    });
    if (counterError) throw toPersuratanError(counterError);
    if (typeof counter !== "number") throw new PersuratanError("Gagal mengambil nomor surat.", 500);
    nomorInduk = counter;
  }

  const nomorSurat = formatNomorSurat(klasifikasi.format_nomor || defaultFormat, {
    noUrut: formatNoUrut(nomorInduk, nomorSub),
    kode: klasifikasi.kode,
    tanggalIso: surat.tanggal_surat,
  });
  const verificationUrl = buildVerificationUrl(surat.verification_token, origin);
  const { content, signedFilePath } = await buildSignedContent(ctx, surat, verificationUrl);
  const documentHash = sha256Hex(
    buildCanonicalSuratString({
      nomor_surat: nomorSurat,
      tanggal_surat: surat.tanggal_surat,
      perihal: surat.perihal,
      tujuan: surat.tujuan,
      signer_name: signer.full_name,
      signer_position: signer.position_title,
      content,
    })
  );

  const now = new Date().toISOString();
  const { data: updated, error: updateError } = await ctx.supabase
    .from("surat_dokumen")
    .update({
      status: "terbit",
      nomor_induk: nomorInduk,
      nomor_surat: nomorSurat,
      document_hash: documentHash,
      signed_file_path: signedFilePath,
      signer_name: signer.full_name,
      signer_position: signer.position_title,
      signer_id_label: signer.id_label,
      signer_id_number: signer.id_number,
      approved_by: ctx.session.id,
      signed_at: now,
      catatan_revisi: null,
      updated_at: now,
    })
    .eq("id", surat.id)
    .eq("status", "menunggu_ttd")
    .select("id");
  if (updateError) throw toPersuratanError(updateError);
  if (!updated || updated.length === 0) {
    throw new PersuratanError("Surat sudah diproses oleh sesi lain.", 409);
  }
  return nomorSurat;
}

export async function approveSurat(ctx: PersuratanContext, idsRaw: unknown, origin: string) {
  const officialId = await requireSignerOfficialId(ctx);
  const ids = readIdList(idsRaw, "surat");

  const [{ data: official, error: officialError }, { data: settings, error: settingsError }] =
    await Promise.all([
      ctx.supabase
        .from("campus_officials")
        .select("full_name, position_title, id_label, id_number")
        .eq("id", officialId)
        .single(),
      ctx.supabase.from("persuratan_settings").select("default_format_nomor").eq("id", 1).single(),
    ]);
  if (officialError) throw toPersuratanError(officialError);
  if (settingsError) throw toPersuratanError(settingsError);

  const issued: string[] = [];
  const failed: string[] = [];
  // Diproses berurutan agar nomor induk surat tunggal terbit sesuai urutan yang dipilih.
  for (const id of ids) {
    try {
      issued.push(
        await approveOne(
          ctx,
          id,
          officialId,
          origin,
          official as SignerSnapshot,
          (settings as { default_format_nomor: string }).default_format_nomor
        )
      );
    } catch (error) {
      if (ids.length === 1) throw error;
      failed.push(error instanceof Error ? error.message : "Gagal diproses.");
    }
  }
  if (issued.length === 0) {
    throw new PersuratanError(`Tidak ada surat yang terbit: ${failed.slice(0, 3).join("; ")}`, 400);
  }
  return { issued, failed };
}

export async function returnSurat(ctx: PersuratanContext, idRaw: unknown, catatanRaw: unknown) {
  const officialId = await requireSignerOfficialId(ctx);
  const catatan = typeof catatanRaw === "string" ? catatanRaw.trim() : "";
  if (!catatan) {
    throw new PersuratanError("Catatan revisi wajib diisi agar penyusun tahu bagian yang diperbaiki.", 400);
  }
  if (catatan.length > 2000) throw new PersuratanError("Catatan revisi maksimal 2000 karakter.", 400);
  const surat = await loadSuratForSigner(ctx, assertUuid(idRaw, "Surat"), officialId);
  if (!canTransition(surat.status, "return")) {
    throw new PersuratanError(getTransitionError("return"), 409);
  }
  const { error } = await ctx.supabase
    .from("surat_dokumen")
    .update({ status: "revisi", catatan_revisi: catatan, updated_at: new Date().toISOString() })
    .eq("id", surat.id)
    .eq("status", "menunggu_ttd");
  if (error) throw toPersuratanError(error);
}

export async function revokeSurat(ctx: PersuratanContext, idRaw: unknown, reasonRaw: unknown) {
  const officialId = await requireSignerOfficialId(ctx);
  const reason = typeof reasonRaw === "string" ? reasonRaw.trim() : "";
  if (!reason) {
    throw new PersuratanError("Alasan pencabutan wajib diisi karena tampil di halaman verifikasi.", 400);
  }
  if (reason.length > 500) throw new PersuratanError("Alasan pencabutan maksimal 500 karakter.", 400);
  const surat = await loadSuratForSigner(ctx, assertUuid(idRaw, "Surat"), officialId);
  if (!canTransition(surat.status, "revoke")) {
    throw new PersuratanError(getTransitionError("revoke"), 409);
  }
  const now = new Date().toISOString();
  const { error } = await ctx.supabase
    .from("surat_dokumen")
    .update({ status: "dicabut", revoked_reason: reason, revoked_at: now, updated_at: now })
    .eq("id", surat.id)
    .eq("status", surat.status);
  if (error) throw toPersuratanError(error);
}
