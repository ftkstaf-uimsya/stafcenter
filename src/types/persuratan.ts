export type SuratJenis = "keluar" | "masuk";

export type SuratSourceMode = "in_app" | "upload";

export type SuratStatus =
  | "draft"
  | "menunggu_ttd"
  | "revisi"
  | "terbit"
  | "dicabut"
  | "arsip";

export type SuratSifat = "Biasa" | "Penting" | "Segera";

export type SuratTemplateTarget = "umum" | "mahasiswa" | "dosen";

export type DisposisiStatus = "dikirim" | "diterima" | "diproses" | "selesai";

export type KopMode = "gambar" | "teks";

export type OfficialIdLabel = "NIP" | "NIDN" | "NUPTK" | "NIY";

export interface QrPosition {
  page: number;
  x_percent: number;
  y_percent: number;
  size_mm: number;
}

export interface SuratKlasifikasi {
  id: string;
  kode: string;
  nama: string;
  format_nomor: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SuratTemplate {
  id: string;
  kode: string;
  nama: string;
  klasifikasi_id: string;
  target: SuratTemplateTarget;
  perihal_default: string;
  isi_template: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PersuratanSettings {
  default_format_nomor: string;
  tempat_surat: string;
  kop_mode: KopMode;
  kop_image_path: string | null;
  kop_baris_1: string;
  kop_baris_2: string;
  kop_baris_3: string;
  kop_baris_4: string;
  margin_top_mm: number;
  margin_right_mm: number;
  margin_bottom_mm: number;
  margin_left_mm: number;
  updated_at: string;
}

export interface SuratSigner {
  official_id: string;
  full_name: string;
  position_title: string;
  id_label: OfficialIdLabel | null;
  id_number: string | null;
  linked_staff_id: string | null;
  linked_staff_name: string | null;
}

export interface SuratBatch {
  id: string;
  judul: string;
  template_id: string | null;
  klasifikasi_id: string;
  signer_official_id: string;
  nomor_induk: number;
  tahun: number;
  tanggal_surat: string;
  created_by: string | null;
  created_at: string;
}

export interface SuratDokumen {
  id: string;
  jenis: SuratJenis;
  source_mode: SuratSourceMode;
  status: SuratStatus;
  klasifikasi_id: string | null;
  template_id: string | null;
  batch_id: string | null;
  nomor_induk: number | null;
  nomor_sub: number | null;
  nomor_surat: string;
  nomor_agenda: string;
  tanggal_surat: string;
  tanggal_diterima: string | null;
  perihal: string;
  lampiran_text: string;
  pengirim: string;
  tujuan: string;
  sifat: SuratSifat;
  content_body: string;
  merge_data: Record<string, string>;
  qr_position: QrPosition;
  file_path: string | null;
  file_name: string | null;
  file_mime: string | null;
  file_sha256: string | null;
  signed_file_path: string | null;
  verification_token: string;
  document_hash: string;
  signer_official_id: string | null;
  signer_name: string | null;
  signer_position: string | null;
  signer_id_label: string | null;
  signer_id_number: string | null;
  approved_by: string | null;
  signed_at: string | null;
  catatan_revisi: string | null;
  revoked_reason: string | null;
  revoked_at: string | null;
  parent_surat_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface SuratDisposisi {
  id: string;
  surat_id: string;
  kepada_official_id: string | null;
  kepada_unit_id: string | null;
  kepada_label: string;
  instruksi: string;
  sifat: SuratSifat;
  batas_waktu: string | null;
  status: DisposisiStatus;
  catatan_tindak_lanjut: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PersuratanViewer {
  staffId: string;
  officialId: string | null;
  isMasterAdmin: boolean;
}

export interface PersuratanData {
  viewer: PersuratanViewer;
  settings: PersuratanSettings;
  kopImageUrl: string | null;
  klasifikasi: SuratKlasifikasi[];
  templates: SuratTemplate[];
  signers: SuratSigner[];
  batches: SuratBatch[];
  dokumen: SuratDokumen[];
}

export type PublicVerificationStatus =
  | "sah"
  | "dicabut"
  | "belum_terbit"
  | "tidak_ditemukan";

export interface PublicSuratVerification {
  status: PublicVerificationStatus;
  nomor_surat?: string;
  tanggal_surat?: string;
  perihal?: string;
  klasifikasi?: string;
  signer_name?: string;
  signer_position?: string;
  signed_at?: string;
  revoked_reason?: string;
  revoked_at?: string;
  hash_prefix?: string;
}
