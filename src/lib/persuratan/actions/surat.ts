import { formatTanggalIndonesia, getYearFromIsoDate } from "@/lib/persuratan/numbering";
import {
  PERSURATAN_BUCKET,
  type PersuratanContext,
  PersuratanError,
  requirePage,
  toPersuratanError,
} from "@/lib/persuratan/server";
import { canTransition, getTransitionError, type SuratKeluarAction } from "@/lib/persuratan/status";
import {
  applyTemplateVariables,
  extractTemplateVariables,
  normalizeVariableName,
} from "@/lib/persuratan/template";
import {
  asInput,
  assertUuid,
  type Input,
  readDate,
  readEnum,
  readIdList,
  readLongText,
  readOptionalUuid,
  readQrPosition,
  readText,
  readUuid,
} from "@/lib/persuratan/validate";
import { generateVerificationToken } from "@/lib/persuratan/verification";
import type { SuratDokumen, SuratSifat, SuratSourceMode, SuratTemplate } from "@/types/persuratan";

const SOURCE_MODES: readonly SuratSourceMode[] = ["in_app", "upload"];
const SIFAT_LIST: readonly SuratSifat[] = ["Biasa", "Penting", "Segera"];
const MAX_BATCH_ROWS = 500;
const MAX_CELL_LENGTH = 500;

async function loadSurat(ctx: PersuratanContext, id: string): Promise<SuratDokumen> {
  const { data, error } = await ctx.supabase
    .from("surat_dokumen")
    .select("*")
    .eq("id", id)
    .eq("jenis", "keluar")
    .maybeSingle();
  if (error) throw toPersuratanError(error);
  if (!data) throw new PersuratanError("Surat tidak ditemukan.", 404);
  return data as SuratDokumen;
}

function assertTransition(surat: SuratDokumen, action: SuratKeluarAction): void {
  if (!canTransition(surat.status, action)) {
    throw new PersuratanError(getTransitionError(action), 409);
  }
}

function readFileFields(data: Input, sourceMode: SuratSourceMode) {
  if (sourceMode === "in_app") {
    return { file_path: null, file_name: null, file_mime: null, file_sha256: null };
  }
  const filePath = readText(data, "file_path", { label: "Berkas PDF", max: 200, required: true });
  if (!/^surat\/[0-9a-f-]{36}\.pdf$/.test(filePath)) {
    throw new PersuratanError("Berkas PDF tidak valid. Unggah ulang berkas surat.", 400);
  }
  return {
    file_path: filePath,
    file_name: readText(data, "file_name", { label: "Nama berkas", max: 240 }),
    file_mime: "application/pdf",
    file_sha256: readText(data, "file_sha256", { label: "Sidik berkas", max: 64, required: true }),
  };
}

function readSuratFields(rawData: unknown) {
  const data = asInput(rawData);
  const sourceMode = readEnum(data, "source_mode", SOURCE_MODES, "Mode surat");
  return {
    source_mode: sourceMode,
    klasifikasi_id: readUuid(data, "klasifikasi_id", "Klasifikasi surat"),
    template_id: readOptionalUuid(data, "template_id", "Template"),
    tanggal_surat: readDate(data, "tanggal_surat", "Tanggal surat"),
    perihal: readText(data, "perihal", { label: "Perihal", max: 280, required: true }),
    lampiran_text: readText(data, "lampiran_text", { label: "Lampiran", max: 80 }) || "-",
    tujuan: readText(data, "tujuan", { label: "Tujuan surat", max: 300 }),
    sifat: readEnum(data, "sifat", SIFAT_LIST, "Sifat surat"),
    content_body: sourceMode === "in_app" ? readLongText(data, "content_body", "Isi surat") : "",
    signer_official_id: readUuid(data, "signer_official_id", "Pejabat penandatangan"),
    qr_position: readQrPosition(data, "qr_position"),
    ...readFileFields(data, sourceMode),
  };
}

export async function createSurat(ctx: PersuratanContext, rawData: unknown) {
  requirePage(ctx.session, "persuratan-keluar");
  const fields = readSuratFields(rawData);
  const { error } = await ctx.supabase.from("surat_dokumen").insert({
    ...fields,
    jenis: "keluar",
    status: "draft",
    verification_token: generateVerificationToken(),
    created_by: ctx.session.id,
  });
  if (error) throw toPersuratanError(error);
}

export async function updateSurat(ctx: PersuratanContext, idRaw: unknown, rawData: unknown) {
  requirePage(ctx.session, "persuratan-keluar");
  const surat = await loadSurat(ctx, assertUuid(idRaw, "Surat"));
  assertTransition(surat, "update");
  const fields = readSuratFields(rawData);
  const { error } = await ctx.supabase
    .from("surat_dokumen")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", surat.id)
    .in("status", ["draft", "revisi"]);
  if (error) throw toPersuratanError(error);
}

export async function deleteSurat(ctx: PersuratanContext, idRaw: unknown): Promise<string | null> {
  requirePage(ctx.session, "persuratan-keluar");
  const surat = await loadSurat(ctx, assertUuid(idRaw, "Surat"));
  assertTransition(surat, "delete");
  const { error } = await ctx.supabase
    .from("surat_dokumen")
    .delete()
    .eq("id", surat.id)
    .in("status", ["draft", "revisi"]);
  if (error) throw toPersuratanError(error);

  if (!surat.file_path) return null;
  // Revisi bisa memakai berkas PDF yang sama dengan surat induknya, jadi berkas hanya dihapus bila tak dipakai lagi.
  const { count } = await ctx.supabase
    .from("surat_dokumen")
    .select("id", { count: "exact", head: true })
    .eq("file_path", surat.file_path);
  if ((count ?? 0) > 0) return null;
  const { error: storageError } = await ctx.supabase.storage
    .from(PERSURATAN_BUCKET)
    .remove([surat.file_path]);
  return storageError
    ? "Surat terhapus, tetapi berkas PDF lamanya gagal dihapus dari penyimpanan."
    : null;
}

export function getSubmitBlocker(surat: SuratDokumen): string | null {
  if (!surat.perihal.trim()) return "perihal belum diisi";
  if (!surat.tujuan.trim()) return "tujuan surat belum diisi";
  if (!surat.signer_official_id) return "pejabat penandatangan belum dipilih";
  if (!surat.klasifikasi_id) return "klasifikasi belum dipilih";
  if (surat.source_mode === "upload" && !surat.file_path) return "berkas PDF belum diunggah";
  if (surat.source_mode === "in_app") {
    if (!surat.content_body.trim()) return "isi surat masih kosong";
    const missing = extractTemplateVariables(surat.content_body);
    if (missing.length > 0) return `variabel belum terisi: ${missing.join(", ")}`;
  }
  return null;
}

export async function submitSurat(ctx: PersuratanContext, idsRaw: unknown) {
  requirePage(ctx.session, "persuratan-keluar");
  const ids = readIdList(idsRaw, "surat");
  const { data, error } = await ctx.supabase
    .from("surat_dokumen")
    .select("*")
    .in("id", ids)
    .eq("jenis", "keluar");
  if (error) throw toPersuratanError(error);

  const ready: string[] = [];
  const skipped: string[] = [];
  for (const surat of (data || []) as SuratDokumen[]) {
    const blocker = canTransition(surat.status, "submit")
      ? getSubmitBlocker(surat)
      : "status tidak dapat diajukan";
    if (blocker) skipped.push(`${surat.perihal || "Tanpa perihal"} (${blocker})`);
    else ready.push(surat.id);
  }
  if (ready.length === 0) {
    throw new PersuratanError(`Tidak ada surat yang bisa diajukan: ${skipped.slice(0, 3).join("; ")}.`, 400);
  }

  const { error: updateError } = await ctx.supabase
    .from("surat_dokumen")
    .update({ status: "menunggu_ttd", updated_at: new Date().toISOString() })
    .in("id", ready)
    .in("status", ["draft", "revisi"]);
  if (updateError) throw toPersuratanError(updateError);
  return { submitted: ready.length, skipped };
}

export async function archiveSurat(ctx: PersuratanContext, idRaw: unknown) {
  requirePage(ctx.session, "persuratan-keluar");
  const surat = await loadSurat(ctx, assertUuid(idRaw, "Surat"));
  assertTransition(surat, "archive");
  const { error } = await ctx.supabase
    .from("surat_dokumen")
    .update({ status: "arsip", updated_at: new Date().toISOString() })
    .eq("id", surat.id)
    .eq("status", surat.status);
  if (error) throw toPersuratanError(error);
}

// Surat terbit tidak pernah diubah; perbaikan dibuat sebagai draft baru yang menunjuk surat lamanya.
export async function createRevision(ctx: PersuratanContext, idRaw: unknown) {
  requirePage(ctx.session, "persuratan-keluar");
  const surat = await loadSurat(ctx, assertUuid(idRaw, "Surat"));
  assertTransition(surat, "create_revision");
  const { error } = await ctx.supabase.from("surat_dokumen").insert({
    jenis: "keluar",
    source_mode: surat.source_mode,
    status: "draft",
    klasifikasi_id: surat.klasifikasi_id,
    template_id: surat.template_id,
    tanggal_surat: surat.tanggal_surat,
    perihal: surat.perihal,
    lampiran_text: surat.lampiran_text,
    tujuan: surat.tujuan,
    sifat: surat.sifat,
    content_body: surat.content_body,
    merge_data: surat.merge_data,
    qr_position: surat.qr_position,
    file_path: surat.file_path,
    file_name: surat.file_name,
    file_mime: surat.file_mime,
    file_sha256: surat.file_sha256,
    signer_official_id: surat.signer_official_id,
    verification_token: generateVerificationToken(),
    parent_surat_id: surat.id,
    created_by: ctx.session.id,
  });
  if (error) throw toPersuratanError(error);
}

function normalizeRow(raw: unknown): Record<string, string> {
  const input = asInput(raw);
  const row: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    const name = normalizeVariableName(key);
    if (!name) continue;
    const text = value === null || value === undefined ? "" : String(value).trim();
    row[name] = text.slice(0, MAX_CELL_LENGTH);
  }
  return row;
}

export async function createBatch(ctx: PersuratanContext, rawData: unknown) {
  requirePage(ctx.session, "persuratan-keluar");
  const data = asInput(rawData);
  const templateId = readUuid(data, "template_id", "Template");
  const signerId = readUuid(data, "signer_official_id", "Pejabat penandatangan");
  const tanggalSurat = readDate(data, "tanggal_surat", "Tanggal surat");
  const judul = readText(data, "judul", { label: "Judul batch", max: 200, required: true });
  const tujuanColumn = normalizeVariableName(
    readText(data, "tujuan_column", { label: "Kolom tujuan", max: 60, required: true })
  );
  const sifat = readEnum(data, "sifat", SIFAT_LIST, "Sifat surat");
  if (!Array.isArray(data.rows) || data.rows.length === 0) {
    throw new PersuratanError("Data Excel kosong. Pastikan baris pertama berisi judul kolom.", 400);
  }
  if (data.rows.length > MAX_BATCH_ROWS) {
    throw new PersuratanError(`Maksimal ${MAX_BATCH_ROWS} baris per batch.`, 400);
  }
  const rows = data.rows.map(normalizeRow);

  const { data: templateRow, error: templateError } = await ctx.supabase
    .from("surat_template")
    .select("*")
    .eq("id", templateId)
    .maybeSingle();
  if (templateError) throw toPersuratanError(templateError);
  if (!templateRow) throw new PersuratanError("Template tidak ditemukan.", 404);
  const template = templateRow as SuratTemplate;

  const tahun = getYearFromIsoDate(tanggalSurat);
  const { data: nomorInduk, error: counterError } = await ctx.supabase.rpc("next_surat_counter", {
    p_scope: "keluar",
    p_tahun: tahun,
  });
  if (counterError) throw toPersuratanError(counterError);
  if (typeof nomorInduk !== "number") {
    throw new PersuratanError("Gagal mengambil nomor induk surat.", 500);
  }

  const { data: batch, error: batchError } = await ctx.supabase
    .from("surat_batch")
    .insert({
      judul,
      template_id: template.id,
      klasifikasi_id: template.klasifikasi_id,
      signer_official_id: signerId,
      nomor_induk: nomorInduk,
      tahun,
      tanggal_surat: tanggalSurat,
      created_by: ctx.session.id,
    })
    .select("id")
    .single();
  if (batchError) throw toPersuratanError(batchError);

  const builtIn = { TANGGAL_SURAT: formatTanggalIndonesia(tanggalSurat) };
  const perihalPattern =
    readText(data, "perihal", { label: "Perihal", max: 280 }) || template.perihal_default;
  let incomplete = 0;
  const documents = rows.map((row, index) => {
    const values = { ...builtIn, ...row };
    const content = applyTemplateVariables(template.isi_template, values);
    if (extractTemplateVariables(content).length > 0 || !(row[tujuanColumn] || "").trim()) {
      incomplete += 1;
    }
    return {
      jenis: "keluar",
      source_mode: "in_app",
      status: "draft",
      klasifikasi_id: template.klasifikasi_id,
      template_id: template.id,
      batch_id: batch.id,
      nomor_induk: nomorInduk,
      nomor_sub: index + 1,
      tanggal_surat: tanggalSurat,
      perihal: applyTemplateVariables(perihalPattern, values).slice(0, 280) || judul,
      tujuan: (row[tujuanColumn] || "").slice(0, 300),
      sifat,
      content_body: content,
      merge_data: row,
      signer_official_id: signerId,
      verification_token: generateVerificationToken(),
      created_by: ctx.session.id,
    };
  });

  const { error: insertError } = await ctx.supabase.from("surat_dokumen").insert(documents);
  if (insertError) {
    // Tanpa surat, batch tak berguna; nomor induk yang sudah diambil tetap tidak dipakai ulang.
    await ctx.supabase.from("surat_batch").delete().eq("id", batch.id);
    throw toPersuratanError(insertError);
  }
  return { nomorInduk, total: documents.length, incomplete };
}
