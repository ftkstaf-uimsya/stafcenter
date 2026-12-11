import { isJenisTa, isProdi } from "@/lib/tugas-akhir/requirements";
import type { TaMahasiswaInput } from "@/types/tugas-akhir";

/** Masukan pengguna yang tidak sah: menjadi HTTP 400 di API atau catatan baris saat impor Excel. */
export class InputError extends Error {}

// NIM ikut menjadi bagian path Storage, jadi hanya huruf, angka, titik, dan tanda hubung.
const NOMOR_INDUK = /^[0-9A-Z][0-9A-Z.-]{3,29}$/;
const MAX_NAMA = 150;
export const MAX_JUDUL = 500;
export const MAX_KOMENTAR = 500;

const asText = (value: unknown) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "");

export function parseNomorInduk(value: unknown, label: "NIM" | "NIS"): string {
  const text = asText(value).toUpperCase();
  if (!NOMOR_INDUK.test(text)) throw new InputError(`${label} tidak valid. Isi 4-30 angka atau huruf tanpa spasi.`);
  return text;
}

export function parseNama(value: unknown): string {
  const text = asText(value);
  if (text.length < 2 || text.length > MAX_NAMA) throw new InputError(`Nama wajib diisi (2-${MAX_NAMA} huruf).`);
  return text;
}

export function parseTahunMasuk(value: unknown): number {
  const year = Number(value);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new InputError("Tahun masuk tidak valid.");
  return year;
}

export function parseOptionalText(value: unknown, label: string, max: number): string | null {
  const text = asText(value);
  if (text.length > max) throw new InputError(`${label} maksimal ${max} karakter.`);
  return text || null;
}

const isBlank = (value: unknown) => value === null || value === undefined || value === "";

/** Whitelist kolom: hanya yang disebut di sini yang bisa masuk ke tabel ta_mahasiswa. */
export function parseMahasiswaInput(raw: unknown): TaMahasiswaInput {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (!isBlank(data.prodi) && !isProdi(data.prodi)) throw new InputError("Program studi tidak dikenal.");
  if (!isBlank(data.jenis_ta) && !isJenisTa(data.jenis_ta)) throw new InputError("Jenis Tugas Akhir tidak dikenal.");
  return {
    nim: parseNomorInduk(data.nim, "NIM"),
    nis: parseNomorInduk(data.nis, "NIS"),
    nama: parseNama(data.nama),
    tahun_masuk: isBlank(data.tahun_masuk) ? null : parseTahunMasuk(data.tahun_masuk),
    prodi: isProdi(data.prodi) ? data.prodi : null,
    jenis_ta: isJenisTa(data.jenis_ta) ? data.jenis_ta : null,
    judul: parseOptionalText(data.judul, "Judul", MAX_JUDUL),
    ujian_seminar: data.ujian_seminar === true,
    revisi_seminar: data.revisi_seminar === true,
    ujian_ta: data.ujian_ta === true,
    revisi_ta: data.revisi_ta === true,
    validasi_ijazah: data.validasi_ijazah === true,
    komentar: parseOptionalText(data.komentar, "Komentar", MAX_KOMENTAR),
  };
}
