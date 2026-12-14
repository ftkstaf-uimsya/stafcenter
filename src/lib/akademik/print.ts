export const JADWAL_PRINT_BODY_CLASS = "printing-jadwal";
export const FACULTY_NAME = "Fakultas Tarbiyah dan Keguruan UIMSYA";

const MAX_LISTED = 3;
const FORBIDDEN_FILE_CHARS = /[\\/:*?"<>|]+/g;

/** "1-F7, 1-SM1, 1-SM2 +1": daftar panjang diringkas agar keterangan & nama berkas tetap pendek. */
export function summarizeLabels(labels: string[], max: number = MAX_LISTED): string {
  if (labels.length <= max) return labels.join(", ");
  return `${labels.slice(0, max).join(", ")} +${labels.length - max}`;
}

/** Bagian keterangan isi PDF; bagian kosong dibuang. */
export function describePrintScope(parts: (string | null | undefined)[]): string {
  return parts.map((p) => p?.trim()).filter(Boolean).join(" • ");
}

/** Nama berkas aman untuk Windows/Android dari judul bagian-bagian. */
export function buildPrintFileName(parts: (string | null | undefined)[]): string {
  return parts
    .map((p) => (p ?? "").replace(FORBIDDEN_FILE_CHARS, "-").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" - ")
    .slice(0, 150)
    .trim();
}

export function formatPrintedAt(now: Date = new Date()): string {
  const text = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
  return `${text} WIB`;
}
