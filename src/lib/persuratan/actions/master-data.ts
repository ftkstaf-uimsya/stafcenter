import { NOMOR_PLACEHOLDERS } from "@/lib/persuratan/numbering";
import {
  type PersuratanContext,
  PersuratanError,
  requirePage,
  toPersuratanError,
} from "@/lib/persuratan/server";
import {
  asInput,
  assertUuid,
  type Input,
  readBoolean,
  readEnum,
  readInt,
  readLongText,
  readOptionalUuid,
  readText,
  readUuid,
} from "@/lib/persuratan/validate";
import type { KopMode, OfficialIdLabel, SuratTemplateTarget } from "@/types/persuratan";

const TEMPLATE_TARGETS: readonly SuratTemplateTarget[] = ["umum", "mahasiswa", "dosen"];
const KOP_MODES: readonly KopMode[] = ["gambar", "teks"];
const ID_LABELS: readonly OfficialIdLabel[] = ["NIP", "NIDN", "NUPTK", "NIY"];

function validateFormatNomor(format: string, label: string): void {
  if (!format.includes("{NO_URUT}")) {
    throw new PersuratanError(
      `${label} wajib memuat {NO_URUT}. Placeholder yang tersedia: ${NOMOR_PLACEHOLDERS.join(", ")}.`,
      400
    );
  }
}

export async function upsertKlasifikasi(ctx: PersuratanContext, id: unknown, rawData: unknown) {
  requirePage(ctx.session, "persuratan-template");
  const data = asInput(rawData);
  const formatNomor = readText(data, "format_nomor", { label: "Format nomor", max: 160 });
  if (formatNomor) validateFormatNomor(formatNomor, "Format nomor klasifikasi");
  const row = {
    kode: readText(data, "kode", { label: "Kode klasifikasi", max: 30, required: true }).toUpperCase(),
    nama: readText(data, "nama", { label: "Nama klasifikasi", max: 160, required: true }),
    format_nomor: formatNomor,
    is_active: readBoolean(data, "is_active", true),
    updated_at: new Date().toISOString(),
  };
  const query = id
    ? ctx.supabase.from("surat_klasifikasi").update(row).eq("id", assertUuid(id, "Klasifikasi"))
    : ctx.supabase.from("surat_klasifikasi").insert(row);
  const { error } = await query;
  if (error) throw toPersuratanError(error);
}

export async function deleteKlasifikasi(ctx: PersuratanContext, id: unknown) {
  requirePage(ctx.session, "persuratan-template");
  const { error } = await ctx.supabase
    .from("surat_klasifikasi")
    .delete()
    .eq("id", assertUuid(id, "Klasifikasi"));
  if (error) throw toPersuratanError(error);
}

export async function upsertTemplate(ctx: PersuratanContext, id: unknown, rawData: unknown) {
  requirePage(ctx.session, "persuratan-template");
  const data = asInput(rawData);
  const row = {
    kode: readText(data, "kode", { label: "Kode template", max: 40, required: true }).toUpperCase(),
    nama: readText(data, "nama", { label: "Nama template", max: 160, required: true }),
    klasifikasi_id: readUuid(data, "klasifikasi_id", "Klasifikasi"),
    target: readEnum(data, "target", TEMPLATE_TARGETS, "Sasaran template"),
    perihal_default: readText(data, "perihal_default", { label: "Perihal bawaan", max: 280 }),
    isi_template: readLongText(data, "isi_template", "Isi template"),
    is_active: readBoolean(data, "is_active", true),
    updated_at: new Date().toISOString(),
  };
  if (!row.isi_template.trim()) {
    throw new PersuratanError("Isi template wajib diisi.", 400);
  }
  const query = id
    ? ctx.supabase.from("surat_template").update(row).eq("id", assertUuid(id, "Template"))
    : ctx.supabase.from("surat_template").insert(row);
  const { error } = await query;
  if (error) throw toPersuratanError(error);
}

export async function deleteTemplate(ctx: PersuratanContext, id: unknown) {
  requirePage(ctx.session, "persuratan-template");
  const { error } = await ctx.supabase
    .from("surat_template")
    .delete()
    .eq("id", assertUuid(id, "Template"));
  if (error) throw toPersuratanError(error);
}

export async function updateSettings(ctx: PersuratanContext, rawData: unknown) {
  requirePage(ctx.session, "persuratan-template");
  const data: Input = asInput(rawData);
  const defaultFormat = readText(data, "default_format_nomor", {
    label: "Format nomor bawaan",
    max: 160,
    required: true,
  });
  validateFormatNomor(defaultFormat, "Format nomor bawaan");
  const kopImagePath = data.kop_image_path;
  if (
    kopImagePath !== null &&
    (typeof kopImagePath !== "string" || !/^kop\/[0-9a-f-]{36}\.(png|jpg)$/.test(kopImagePath))
  ) {
    throw new PersuratanError("Gambar kop tidak valid. Unggah ulang gambar kop.", 400);
  }
  const row = {
    default_format_nomor: defaultFormat,
    tempat_surat: readText(data, "tempat_surat", { label: "Tempat surat", max: 80 }),
    kop_mode: readEnum(data, "kop_mode", KOP_MODES, "Mode kop"),
    kop_image_path: kopImagePath,
    kop_baris_1: readText(data, "kop_baris_1", { label: "Kop baris 1", max: 160 }),
    kop_baris_2: readText(data, "kop_baris_2", { label: "Kop baris 2", max: 160 }),
    kop_baris_3: readText(data, "kop_baris_3", { label: "Kop baris 3", max: 200 }),
    kop_baris_4: readText(data, "kop_baris_4", { label: "Kop baris 4", max: 200 }),
    margin_top_mm: readInt(data, "margin_top_mm", "Margin atas", 5, 50),
    margin_right_mm: readInt(data, "margin_right_mm", "Margin kanan", 5, 50),
    margin_bottom_mm: readInt(data, "margin_bottom_mm", "Margin bawah", 5, 50),
    margin_left_mm: readInt(data, "margin_left_mm", "Margin kiri", 5, 50),
    updated_at: new Date().toISOString(),
  };
  const { error } = await ctx.supabase.from("persuratan_settings").update(row).eq("id", 1);
  if (error) throw toPersuratanError(error);
}

// Menautkan akun ke pejabat menentukan siapa yang boleh menandatangani, jadi hanya Master Admin.
export async function updateSigner(ctx: PersuratanContext, officialIdRaw: unknown, rawData: unknown) {
  if (ctx.session.role !== "master_admin") {
    throw new PersuratanError("Hanya Master Admin yang dapat mengatur pejabat penandatangan.", 403);
  }
  const officialId = assertUuid(officialIdRaw, "Pejabat");
  const data = asInput(rawData);
  const idLabelRaw = data.id_label;
  const idLabel =
    idLabelRaw === null || idLabelRaw === ""
      ? null
      : readEnum(data, "id_label", ID_LABELS, "Jenis nomor induk");
  const idNumber = readText(data, "id_number", { label: "Nomor induk", max: 40 }) || null;
  const linkedStaffId = readOptionalUuid(data, "linked_staff_id", "Akun penandatangan");

  const { error: officialError } = await ctx.supabase
    .from("campus_officials")
    .update({ id_label: idLabel, id_number: idNumber, updated_at: new Date().toISOString() })
    .eq("id", officialId);
  if (officialError) throw toPersuratanError(officialError);

  const { error: unlinkError } = await ctx.supabase
    .from("staff_accounts")
    .update({ official_id: null })
    .eq("official_id", officialId);
  if (unlinkError) throw toPersuratanError(unlinkError);

  if (linkedStaffId) {
    const { error: linkError } = await ctx.supabase
      .from("staff_accounts")
      .update({ official_id: officialId })
      .eq("id", linkedStaffId);
    if (linkError) {
      throw linkError.code === "23505"
        ? new PersuratanError("Akun tersebut sudah ditautkan ke pejabat lain.", 409)
        : toPersuratanError(linkError);
    }
  }
}
