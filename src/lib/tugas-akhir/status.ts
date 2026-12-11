import type { TaMahasiswa } from "@/types/tugas-akhir";

export type TahapStatus = "belum" | "revisi" | "sudah";

type RekapRow = Pick<
  TaMahasiswa,
  "ujian_seminar" | "revisi_seminar" | "ujian_ta" | "revisi_ta" | "validasi_ijazah" | "jenis_ta"
>;

function tahapStatus(ujian: boolean, revisi: boolean): TahapStatus {
  if (!ujian) return "belum";
  return revisi ? "sudah" : "revisi";
}

export const seminarStatus = (m: RekapRow) => tahapStatus(m.ujian_seminar, m.revisi_seminar);
export const taStatus = (m: RekapRow) => tahapStatus(m.ujian_ta, m.revisi_ta);

export interface RekapTa {
  seminar: Record<TahapStatus, number>;
  ta: Record<TahapStatus, number>;
  validasi: { belum: number; sudah: number };
  total: number;
  skripsi: number;
  artikel: number;
  buku: number;
}

export function hitungRekap(list: RekapRow[]): RekapTa {
  const rekap: RekapTa = {
    seminar: { belum: 0, revisi: 0, sudah: 0 },
    ta: { belum: 0, revisi: 0, sudah: 0 },
    validasi: { belum: 0, sudah: 0 },
    total: list.length,
    skripsi: 0,
    artikel: 0,
    buku: 0,
  };
  for (const m of list) {
    rekap.seminar[seminarStatus(m)] += 1;
    rekap.ta[taStatus(m)] += 1;
    rekap.validasi[m.validasi_ijazah ? "sudah" : "belum"] += 1;
    if (m.jenis_ta) rekap[m.jenis_ta] += 1;
  }
  return rekap;
}
