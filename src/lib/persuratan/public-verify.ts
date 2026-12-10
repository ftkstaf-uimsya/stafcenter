import { getSupabaseServerClient } from "@/lib/supabase/server";
import { isVerificationToken } from "@/lib/persuratan/verification";
import type { PublicSuratVerification, SuratStatus } from "@/types/persuratan";

interface PublicSuratRow {
  id: string;
  status: SuratStatus;
  nomor_surat: string;
  tanggal_surat: string;
  perihal: string;
  klasifikasi_id: string | null;
  signer_name: string | null;
  signer_position: string | null;
  signed_at: string | null;
  revoked_reason: string | null;
  revoked_at: string | null;
  document_hash: string;
}

// Kolom publik di-whitelist: isi surat, tujuan, dan data mahasiswa tidak pernah dibaca di sini.
const PUBLIC_COLUMNS =
  "id, status, nomor_surat, tanggal_surat, perihal, klasifikasi_id, signer_name, signer_position, signed_at, revoked_reason, revoked_at, document_hash";

export async function getPublicSuratVerification(
  rawToken: string
): Promise<PublicSuratVerification | null> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return null;

  const token = rawToken.trim().toUpperCase();
  if (!isVerificationToken(token)) return { status: "tidak_ditemukan" };

  const { data, error } = await supabase
    .from("surat_dokumen")
    .select(PUBLIC_COLUMNS)
    .eq("verification_token", token)
    .eq("jenis", "keluar")
    .maybeSingle();
  if (error) throw new Error(`Gagal memeriksa surat: ${error.message}`);

  const row = data as PublicSuratRow | null;
  const result = row ? await toPublicResult(row) : { status: "tidak_ditemukan" as const };

  // Log hanya pelengkap audit; kegagalannya tidak boleh membuat verifikasi publik gagal.
  await supabase
    .from("surat_verifikasi_log")
    .insert({ surat_id: row?.id ?? null, token, hasil: result.status });

  return result;
}

async function toPublicResult(row: PublicSuratRow): Promise<PublicSuratVerification> {
  if (row.status !== "terbit" && row.status !== "arsip" && row.status !== "dicabut") {
    return { status: "belum_terbit" };
  }
  let klasifikasi: string | undefined;
  const supabase = getSupabaseServerClient();
  if (supabase && row.klasifikasi_id) {
    const { data } = await supabase
      .from("surat_klasifikasi")
      .select("nama")
      .eq("id", row.klasifikasi_id)
      .maybeSingle();
    klasifikasi = (data?.nama as string | undefined) ?? undefined;
  }
  return {
    status: row.status === "dicabut" ? "dicabut" : "sah",
    nomor_surat: row.nomor_surat,
    tanggal_surat: row.tanggal_surat,
    perihal: row.perihal,
    klasifikasi,
    signer_name: row.signer_name ?? undefined,
    signer_position: row.signer_position ?? undefined,
    signed_at: row.signed_at ?? undefined,
    revoked_reason: row.revoked_reason ?? undefined,
    revoked_at: row.revoked_at ?? undefined,
    hash_prefix: row.document_hash.slice(0, 12).toUpperCase(),
  };
}
