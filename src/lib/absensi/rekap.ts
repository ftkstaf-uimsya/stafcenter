import { getHolidayOnDate } from "@/lib/workspace/holidays";
import type {
  AbsensiCatatan,
  AbsensiKategori,
  AbsensiKind,
  AbsensiPeserta,
  AbsensiSettings,
  AbsensiStatus,
} from "@/types/absensi";

export const KATEGORI_LABELS: Record<AbsensiKategori, string> = { dosen: "Dosen", staf: "Staf" };
export const KIND_LABELS: Record<AbsensiKind, string> = { datang: "Datang", pulang: "Pulang" };
export const STATUS_LABELS: Record<AbsensiStatus, string> = {
  sah: "Sah",
  menunggu: "Menunggu Verifikasi",
  disahkan: "Disahkan Admin",
  ditolak: "Ditolak",
};
export const WEEKDAY_LABELS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

const JAKARTA = "Asia/Jakarta";
const TIME_FORMAT = new Intl.DateTimeFormat("en-GB", { timeZone: JAKARTA, hour: "2-digit", minute: "2-digit", hour12: false });
const DATE_FORMAT = new Intl.DateTimeFormat("en-CA", { timeZone: JAKARTA });
const LONG_DATE_FORMAT = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** Tanggal WIB "YYYY-MM-DD" dari sebuah waktu. */
export const jakartaDate = (at: Date | string) => DATE_FORMAT.format(new Date(at));

/** Jam WIB "HH:MM" dari sebuah waktu. */
export const jakartaTime = (at: Date | string) => TIME_FORMAT.format(new Date(at));

/** "2026-12-11" → "Jumat, 11 Desember 2026" (tanggal tanpa jam, jadi tidak digeser zona waktu). */
export const formatLongDate = (date: string) => LONG_DATE_FORMAT.format(new Date(`${date}T00:00:00Z`));

export const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Tanggal pertama dan terakhir dari bulan "YYYY-MM". */
export function monthRange(month: string): { from: string; to: string } {
  const [year, mon] = month.split("-").map(Number);
  const last = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

export function datesBetween(from: string, to: string): string[] {
  const dates: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) dates.push(d);
  return dates;
}

/** Nama libur (mingguan atau nasional) pada tanggal itu, atau null bila hari kerja. */
export function holidayName(date: string, liburMingguan: number[]): string | null {
  const weekday = weekdayOf(date);
  if (liburMingguan.includes(weekday)) return `Libur hari ${WEEKDAY_LABELS[weekday]}`;
  return getHolidayOnDate(date)?.name ?? null;
}

/** Hanya absen sah atau disahkan admin yang dihitung hadir. */
export const isCounted = (catatan: Pick<AbsensiCatatan, "status">) =>
  catatan.status === "sah" || catatan.status === "disahkan";

export interface DayRecord {
  datang: AbsensiCatatan | null;
  pulang: AbsensiCatatan | null;
}

/** Peta peserta → tanggal → absen datang/pulang. */
export function indexCatatan(catatan: AbsensiCatatan[]): Map<string, Map<string, DayRecord>> {
  const index = new Map<string, Map<string, DayRecord>>();
  for (const c of catatan) {
    const byDate = index.get(c.peserta_id) ?? new Map<string, DayRecord>();
    const day = byDate.get(c.attendance_date) ?? { datang: null, pulang: null };
    day[c.kind] = c;
    byDate.set(c.attendance_date, day);
    index.set(c.peserta_id, byDate);
  }
  return index;
}

export const isLate = (datang: AbsensiCatatan, settings: AbsensiSettings) =>
  jakartaTime(datang.recorded_at) > settings.staf_batas_datang;

export const isEarlyLeave = (pulang: AbsensiCatatan, settings: AbsensiSettings) =>
  jakartaTime(pulang.recorded_at) < settings.staf_batas_pulang;

export function durationMinutes(day: DayRecord): number | null {
  if (!day.datang || !day.pulang) return null;
  return Math.max(0, Math.round((Date.parse(day.pulang.recorded_at) - Date.parse(day.datang.recorded_at)) / 60_000));
}

export function formatDuration(minutes: number | null): string {
  if (minutes === null) return "-";
  return `${Math.floor(minutes / 60)} j ${String(minutes % 60).padStart(2, "0")} m`;
}

export interface RekapRow {
  peserta: AbsensiPeserta;
  hadir: number;
  terlambat: number;
  pulangAwal: number;
  tidakPulang: number;
  tanpaKeterangan: number;
  hadirHariLibur: number;
  menunggu: number;
  totalMinutes: number;
  /** Rata-rata jam datang "HH:MM", null bila belum pernah hadir. */
  rataDatang: string | null;
}

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const fromMinutes = (total: number) =>
  `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(Math.round(total % 60)).padStart(2, "0")}`;

/**
 * Rekap satu peserta pada rentang tanggal. Hari yang belum selesai (hari ini) tidak dihitung
 * "tanpa keterangan" atau "tidak absen pulang", dan hari sebelum peserta terdaftar dilewati.
 * Aturan jam dan "tanpa keterangan" hanya untuk staf; jam kerja dosen fleksibel.
 */
export function buildRekapRow(
  peserta: AbsensiPeserta,
  days: Map<string, DayRecord> | undefined,
  dates: string[],
  settings: AbsensiSettings,
  today: string
): RekapRow {
  const row: RekapRow = {
    peserta,
    hadir: 0,
    terlambat: 0,
    pulangAwal: 0,
    tidakPulang: 0,
    tanpaKeterangan: 0,
    hadirHariLibur: 0,
    menunggu: 0,
    totalMinutes: 0,
    rataDatang: null,
  };
  const isStaf = peserta.kategori === "staf";
  const registeredOn = jakartaDate(peserta.created_at);
  let datangMinutesSum = 0;

  for (const date of dates) {
    if (date > today || date < registeredOn) continue;
    const day = days?.get(date);
    const datang = day?.datang && isCounted(day.datang) ? day.datang : null;
    const pulang = day?.pulang && isCounted(day.pulang) ? day.pulang : null;
    if (day?.datang?.status === "menunggu") row.menunggu += 1;
    if (day?.pulang?.status === "menunggu") row.menunggu += 1;
    const libur = holidayName(date, settings.libur_mingguan);

    if (!datang) {
      if (isStaf && !libur && date < today && day?.datang?.status !== "menunggu") row.tanpaKeterangan += 1;
      continue;
    }
    row.hadir += 1;
    if (libur) row.hadirHariLibur += 1;
    datangMinutesSum += toMinutes(jakartaTime(datang.recorded_at));
    if (pulang) row.totalMinutes += durationMinutes({ datang, pulang }) ?? 0;
    else if (date < today && day?.pulang?.status !== "menunggu") row.tidakPulang += 1;
    if (isStaf && !libur) {
      if (isLate(datang, settings)) row.terlambat += 1;
      if (pulang && isEarlyLeave(pulang, settings)) row.pulangAwal += 1;
    }
  }
  row.rataDatang = row.hadir > 0 ? fromMinutes(datangMinutesSum / row.hadir) : null;
  return row;
}

export function buildRekap(
  peserta: AbsensiPeserta[],
  catatan: AbsensiCatatan[],
  from: string,
  to: string,
  settings: AbsensiSettings,
  today: string
): RekapRow[] {
  const index = indexCatatan(catatan);
  const dates = datesBetween(from, to);
  return peserta.map((p) => buildRekapRow(p, index.get(p.id), dates, settings, today));
}

/** Absen apa yang berikutnya: datang dulu, lalu pulang, lalu selesai untuk hari ini. */
export function nextKind(day: { datang: unknown; pulang: unknown }): AbsensiKind | null {
  if (!day.datang) return "datang";
  if (!day.pulang) return "pulang";
  return null;
}

export const byName = (a: { full_name: string }, b: { full_name: string }) => a.full_name.localeCompare(b.full_name, "id");
