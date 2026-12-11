import { PRODI_ENUM_LIST, PRODI_LABELS } from "@/lib/supabase/seed-data";
import type { ProdiCode } from "@/types/sarpras";
import type { JenisTa, JenisUjian, StatusPendaftaran, SyaratKey } from "@/types/tugas-akhir";

export const PRODI_OPTIONS = PRODI_ENUM_LIST.map((code) => ({ value: code, label: `${code} - ${PRODI_LABELS[code]}` }));

export const JENIS_TA_LABELS: Record<JenisTa, string> = {
  skripsi: "Skripsi",
  artikel: "Artikel",
  buku: "Buku",
};

export const JENIS_UJIAN: Record<JenisUjian, { label: string; jenisTa: JenisTa }> = {
  seminar_proposal: { label: "Seminar Proposal", jenisTa: "skripsi" },
  ujian_komprehensif: { label: "Ujian Komprehensif", jenisTa: "artikel" },
  seminar_buku: { label: "Seminar Buku", jenisTa: "buku" },
};

export const JENIS_TA_LIST = Object.keys(JENIS_TA_LABELS) as JenisTa[];
export const JENIS_UJIAN_LIST = Object.keys(JENIS_UJIAN) as JenisUjian[];

export const STATUS_PENDAFTARAN_LABELS: Record<StatusPendaftaran, string> = {
  menunggu: "Menunggu",
  lengkap: "Lengkap",
  perbaikan: "Perlu Perbaikan",
};

export const SYARAT_BERKAS: readonly { key: SyaratKey; label: string }[] = [
  { key: "quran", label: "Sertifikat Lulus Tes Baca Al Qur'an dari UPT Bina Qur'ani" },
  { key: "bahasa", label: "Sertifikat Lulus Tes Bahasa Inggris/Arab" },
  { key: "spp", label: "Bukti Lunas SPP Terpadu" },
  { key: "persetujuan", label: "Lembar Persetujuan Bertanda Tangan dan Stempel Fakultas" },
  { key: "bimbingan", label: "Kartu Bimbingan" },
  { key: "plagiasi", label: "Cek Plagiasi (Turnitin) Bertanda Tangan Kaprodi dan Berstempel Fakultas" },
  { key: "validasi_ijazah", label: "Bukti Validasi Ijazah" },
  { key: "draft", label: "File Proposal Tugas Akhir / Draft Artikel / Draft Buku" },
];

export const MAX_BERKAS_BYTES = 10 * 1024 * 1024;
export const BERKAS_MIME = "image/jpeg";
export const BERKAS_ACCEPT = ".jpg,.jpeg,image/jpeg";
export const BERKAS_INVALID_MESSAGE = "Berkas wajib berformat JPG dengan ukuran maksimal 10 MB.";

export function isValidBerkas(name: string, size: number): boolean {
  return /\.jpe?g$/i.test(name) && size > 0 && size <= MAX_BERKAS_BYTES;
}

export function isSyaratKey(value: unknown): value is SyaratKey {
  return SYARAT_BERKAS.some((s) => s.key === value);
}

export function isJenisUjian(value: unknown): value is JenisUjian {
  return (JENIS_UJIAN_LIST as unknown[]).includes(value);
}

export function isJenisTa(value: unknown): value is JenisTa {
  return (JENIS_TA_LIST as unknown[]).includes(value);
}

export function isProdi(value: unknown): value is ProdiCode {
  return (PRODI_ENUM_LIST as unknown[]).includes(value);
}

const TAHUN_MASUK_COUNT = 6;

/** Angkatan terbaru lebih dulu, dihitung dari tahun berjalan WIB. */
export function tahunMasukOptions(now: Date = new Date()): number[] {
  const year = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric" }).format(now));
  return Array.from({ length: TAHUN_MASUK_COUNT }, (_, i) => year - i);
}
