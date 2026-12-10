const ROMAN_MONTHS = [
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
];

const BULAN_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export const NOMOR_PLACEHOLDERS = [
  "{NO_URUT}",
  "{KODE}",
  "{BULAN_ROMAWI}",
  "{BULAN}",
  "{TAHUN}",
] as const;

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

interface DateParts {
  year: number;
  month: number;
  day: number;
}

// Tanggal surat disimpan sebagai DATE (YYYY-MM-DD) dalam kalender WIB, jadi dibaca per bagian
// tanpa `new Date()` agar tidak bergeser zona waktu.
export function parseIsoDate(isoDate: string): DateParts | null {
  const match = ISO_DATE_PATTERN.exec(isoDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

export function toRomanMonth(month: number): string {
  const roman = ROMAN_MONTHS[month - 1];
  if (!roman) throw new Error(`Bulan tidak valid: ${month}`);
  return roman;
}

export function formatTanggalIndonesia(isoDate: string): string {
  const parts = parseIsoDate(isoDate);
  if (!parts) return isoDate;
  return `${String(parts.day).padStart(2, "0")} ${BULAN_ID[parts.month - 1]} ${parts.year}`;
}

// Surat tunggal memakai nomor induk saja ("188"); surat dalam batch memakai induk.sub ("188.7").
export function formatNoUrut(nomorInduk: number, nomorSub: number | null): string {
  return nomorSub === null ? String(nomorInduk) : `${nomorInduk}.${nomorSub}`;
}

export function formatNomorSurat(
  pattern: string,
  params: { noUrut: string; kode: string; tanggalIso: string }
): string {
  const parts = parseIsoDate(params.tanggalIso);
  if (!parts) throw new Error("Tanggal surat tidak valid untuk penomoran.");
  if (!pattern.includes("{NO_URUT}")) {
    throw new Error("Format nomor wajib memuat {NO_URUT}.");
  }
  return pattern
    .replace(/\{NO_URUT\}/g, params.noUrut)
    .replace(/\{KODE\}/g, params.kode.trim())
    .replace(/\{BULAN_ROMAWI\}/g, toRomanMonth(parts.month))
    .replace(/\{BULAN\}/g, String(parts.month).padStart(2, "0"))
    .replace(/\{TAHUN\}/g, String(parts.year));
}

export function formatNomorAgenda(noUrut: number, tanggalIso: string): string {
  const parts = parseIsoDate(tanggalIso);
  if (!parts) throw new Error("Tanggal diterima tidak valid untuk nomor agenda.");
  return `AGD/${String(noUrut).padStart(3, "0")}/${toRomanMonth(parts.month)}/${parts.year}`;
}

export function getYearFromIsoDate(isoDate: string): number {
  const parts = parseIsoDate(isoDate);
  if (!parts) throw new Error("Tanggal tidak valid.");
  return parts.year;
}

const WIB_TIMESTAMP_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

// Modul ini dipakai juga oleh komponen server, jadi tidak bisa memakai helper dari sirkulasi-utils ("use client").
export function formatTimestampWib(iso: string | null | undefined): string {
  if (!iso) return "-";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return `${WIB_TIMESTAMP_FORMATTER.format(parsed)} WIB`;
}
