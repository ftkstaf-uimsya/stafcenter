export type AbsensiKategori = "dosen" | "staf";
export type AbsensiKind = "datang" | "pulang";
export type AbsensiStatus = "sah" | "menunggu" | "disahkan" | "ditolak";

export interface AbsensiPeserta {
  id: string;
  nipy: string | null;
  full_name: string;
  jabatan: string;
  kategori: AbsensiKategori;
  lecturer_id: string | null;
  phone: string | null;
  link_token: string;
  link_rotated_at: string;
  is_active: boolean;
  created_at: string;
}

export interface AbsensiZona {
  id: string;
  nama: string;
  latitude: number;
  longitude: number;
  radius_m: number;
  is_active: boolean;
}

/** Catatan untuk admin. Path foto tidak pernah dikirim ke klien; foto dibuka lewat /api/absensi/foto/[id]. */
export interface AbsensiCatatan {
  id: string;
  peserta_id: string;
  kind: AbsensiKind;
  recorded_at: string;
  attendance_date: string;
  latitude: number;
  longitude: number;
  accuracy_m: number;
  zona_nama: string | null;
  distance_m: number;
  status: AbsensiStatus;
  keterangan: string | null;
  shared_device: boolean;
  has_photo: boolean;
  photo_deleted: boolean;
  verified_by: string | null;
  verified_at: string | null;
}

export interface AbsensiSettings {
  /** "HH:MM" WIB. */
  staf_batas_datang: string;
  staf_batas_pulang: string;
  /** Nomor hari JavaScript: 0 = Minggu … 6 = Sabtu. */
  libur_mingguan: number[];
  max_accuracy_m: number;
  foto_retensi_hari: number;
  updated_at: string | null;
  updated_by: string | null;
}

export interface AbsensiAdminData {
  today: string;
  from: string;
  to: string;
  peserta: AbsensiPeserta[];
  zona: AbsensiZona[];
  settings: AbsensiSettings;
  catatan: AbsensiCatatan[];
  /** Semua catatan luar zona yang belum diputuskan, tanpa batas tanggal. */
  menunggu: AbsensiCatatan[];
}

/** Ringkasan satu absen yang ditampilkan di halaman publik pemilik link (tanpa foto & koordinat). */
export interface AbsenPublicEntry {
  time: string;
  status: AbsensiStatus;
  zona_nama: string | null;
}

export interface AbsenPublicDay {
  date: string;
  datang: AbsenPublicEntry | null;
  pulang: AbsenPublicEntry | null;
}

/** Satu kelas yang diajar hari ini, dari Jadwal Kuliah. kampus = zona gedung ruangannya ("Kampus 1"/"Kampus 2"). */
export interface AbsenJadwal {
  start: string;
  end: string;
  course_name: string;
  room: string | null;
  kampus: string | null;
}

/** Zona aktif yang dikirim ke form publik agar kampus bisa ditebak langsung di HP; keputusan sah tetap di server. */
export type AbsenPublicZona = Pick<AbsensiZona, "nama" | "latitude" | "longitude" | "radius_m" | "is_active">;

export interface AbsenPublicData {
  peserta: { full_name: string; nipy: string | null; jabatan: string; kategori: AbsensiKategori };
  serverTime: string;
  today: AbsenPublicDay;
  /** Nama libur bila hari ini hari libur; absen tetap bisa dikirim. */
  holiday: string | null;
  nextKind: AbsensiKind | null;
  history: AbsenPublicDay[];
  zona: AbsenPublicZona[];
  jadwal: AbsenJadwal[];
}

export interface AbsenSubmitResult {
  message: string;
  status: AbsensiStatus;
  zona_nama: string | null;
  distance_m: number;
  time: string;
}
