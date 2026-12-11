import type { ProdiCode } from "@/types/sarpras";

export type JenisTa = "skripsi" | "artikel" | "buku";
export type JenisUjian = "seminar_proposal" | "ujian_komprehensif" | "seminar_buku";
export type StatusPendaftaran = "menunggu" | "lengkap" | "perbaikan";
export type SyaratKey =
  | "quran"
  | "bahasa"
  | "spp"
  | "persetujuan"
  | "bimbingan"
  | "plagiasi"
  | "validasi_ijazah"
  | "draft";

/** Isi data mahasiswa yang boleh diubah staf (tanpa id & waktu). */
export interface TaMahasiswaInput {
  nim: string;
  nis: string;
  nama: string;
  tahun_masuk: number | null;
  prodi: ProdiCode | null;
  jenis_ta: JenisTa | null;
  judul: string | null;
  ujian_seminar: boolean;
  revisi_seminar: boolean;
  ujian_ta: boolean;
  revisi_ta: boolean;
  validasi_ijazah: boolean;
  komentar: string | null;
}

export interface TaMahasiswa extends TaMahasiswaInput {
  id: string;
}

/** Berkas tersimpan di Storage; hanya dipakai di server. */
export interface TaBerkas {
  path: string;
  name: string;
  mime: string;
  size: number;
}

/** Path penyimpanan tidak pernah dikirim ke klien. */
export type TaBerkasInfo = Pick<TaBerkas, "name" | "size">;

export interface TaRiwayatPendaftaran {
  id: string;
  jenis_ujian: JenisUjian;
  status: StatusPendaftaran;
  catatan: string | null;
  created_at: string;
}

export interface TaPendaftaran extends TaRiwayatPendaftaran {
  berkas: Partial<Record<SyaratKey, TaBerkasInfo>>;
  diperiksa_oleh: string | null;
  diperiksa_at: string | null;
  mahasiswa: Pick<TaMahasiswa, "id" | "nim" | "nis" | "nama" | "tahun_masuk" | "prodi">;
}

/** Bagian yang tidak boleh diakses akun dikembalikan kosong. */
export interface TugasAkhirData {
  mahasiswa: TaMahasiswa[];
  pendaftaran: TaPendaftaran[];
}

/** Ringkasan yang ikut dimuat bersama data operasional: badge sidebar & Cari Cepat. */
export interface TaBootstrap {
  mahasiswa: Pick<TaMahasiswa, "id" | "nim" | "nama" | "judul">[];
  menunggu: number;
}

export interface TaStatusMahasiswa {
  mahasiswa: TaMahasiswaInput;
  riwayat: TaRiwayatPendaftaran[];
}

export interface TaImportIssue {
  rowNumber: number;
  message: string;
}

export interface TaImportSummary {
  totalRows: number;
  baru: number;
  diubah: number;
  sama: number;
  issues: TaImportIssue[];
}
