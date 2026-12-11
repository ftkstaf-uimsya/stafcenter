import { matchZone } from "@/lib/absensi/geo";
import type { AbsenJadwal, AbsenPublicDay, AbsenPublicZona } from "@/types/absensi";

/** Fungsi murni untuk form absen publik (dipakai di browser, tanpa akses server). */

export interface LokasiTerdeteksi {
  /** Nama zona terdekat, null bila belum ada zona aktif. */
  nama: string | null;
  inside: boolean;
  distance: number;
}

/** Tebakan kampus langsung di HP. Hanya tampilan: status sah tetap diputuskan server. */
export function detectKampus(zona: AbsenPublicZona[], latitude: number, longitude: number): LokasiTerdeteksi {
  const match = matchZone(zona, latitude, longitude);
  return { nama: match.zona?.nama ?? null, inside: match.inside, distance: Math.round(match.distance) };
}

const lokasiKelas = (j: AbsenJadwal) => [j.kampus, j.room ? `Ruang ${j.room}` : null].filter(Boolean).join(", ");

/**
 * Pengingat jam kelas untuk pilihan Datang/Pulang. Jenis absen tetap dipilih otomatis
 * (Datang dulu, lalu Pulang); jadwal hanya memberi konteks, tidak mengubah aturan rekap dosen.
 */
export function jadwalHint(jadwal: AbsenJadwal[], today: AbsenPublicDay, nowHHMM: string): string | null {
  if (jadwal.length === 0) return null;
  const pertama = jadwal[0];
  const terakhir = jadwal.reduce((a, b) => (b.end > a.end ? b : a));
  if (!today.datang) {
    const tempat = lokasiKelas(pertama);
    return nowHHMM < pertama.start
      ? `Kelas pertama mulai ${pertama.start}${tempat ? ` di ${tempat}` : ""}.`
      : `Kelas pertama sudah mulai ${pertama.start}${tempat ? ` di ${tempat}` : ""}.`;
  }
  if (!today.pulang) {
    return nowHHMM < terakhir.end
      ? `Kelas terakhir selesai ${terakhir.end}. Absen Pulang setelah kelas selesai.`
      : `Kelas hari ini sudah selesai ${terakhir.end}. Silakan absen Pulang.`;
  }
  return null;
}

/** Kampus tempat mengajar hari ini (tanpa duplikat), untuk dibandingkan dengan lokasi terdeteksi. */
export const kampusMengajar = (jadwal: AbsenJadwal[]) =>
  [...new Set(jadwal.map((j) => j.kampus).filter((k): k is string => Boolean(k)))];
