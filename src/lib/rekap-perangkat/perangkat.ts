import { PRODI_ENUM_LIST, PRODI_LABELS } from "@/lib/supabase/seed-data";
import type { PerangkatDocType, PerangkatRow } from "@/types/rekap-perangkat";

export const PERANGKAT_DOC_TYPES: readonly PerangkatDocType[] = ["rps", "rtm", "kontrak", "uts", "uas"];

export const DOC_LABELS: Record<PerangkatDocType, string> = {
  rps: "RPS",
  rtm: "RTM",
  kontrak: "Kontrak Kuliah",
  uts: "Soal UTS",
  uas: "Soal UAS",
};

export function isDocType(value: unknown): value is PerangkatDocType {
  return typeof value === "string" && (PERANGKAT_DOC_TYPES as readonly string[]).includes(value);
}

/* ---------- Berkas ---------- */

export const MAX_PERANGKAT_FILE_BYTES = 4 * 1024 * 1024;

export const PERANGKAT_FILE_MIME: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export const PERANGKAT_FILE_ACCEPT = ".pdf,.doc,.docx";

export const FILE_TOO_LARGE_MESSAGE =
  "Ukuran berkas maksimal 4 MB. Perkecil dulu: di Word pilih Simpan Sebagai PDF dengan opsi \"Ukuran minimum\", atau kompres gambar lewat Format Gambar > Kompres Gambar.";

/** Ekstensi berkas (huruf kecil, tanpa titik) bila termasuk jenis yang diterima. */
export function perangkatFileExtension(fileName: string): string | null {
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  return ext in PERANGKAT_FILE_MIME ? ext : null;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/* ---------- Status & rekap ---------- */

export type DocFilter = PerangkatDocType | "ALL";

export function docsFor(filter: DocFilter): readonly PerangkatDocType[] {
  return filter === "ALL" ? PERANGKAT_DOC_TYPES : [filter];
}

export function missingDocs(row: PerangkatRow, filter: DocFilter = "ALL"): PerangkatDocType[] {
  if (!row.is_required) return [];
  return docsFor(filter).filter((doc) => !row.documents[doc]);
}

export function countSubmitted(row: PerangkatRow): number {
  return PERANGKAT_DOC_TYPES.filter((doc) => row.documents[doc]).length;
}

export function percent(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

export interface DocProgress {
  submitted: number;
  required: number;
}

export interface ProdiProgress {
  prodi: string;
  rows: number;
  complete: number;
  docs: Record<PerangkatDocType, DocProgress>;
}

const emptyDocProgress = (): Record<PerangkatDocType, DocProgress> => ({
  rps: { submitted: 0, required: 0 },
  rtm: { submitted: 0, required: 0 },
  kontrak: { submitted: 0, required: 0 },
  uts: { submitted: 0, required: 0 },
  uas: { submitted: 0, required: 0 },
});

/** Nama baris total fakultas pada tabel Progres per Prodi. */
export const ALL_PRODI_KEY = "FTK";

/** Rekap per prodi dan total fakultas; hanya baris wajib yang dihitung. */
export function summarizeByProdi(rows: PerangkatRow[]): { prodi: ProdiProgress[]; total: ProdiProgress } {
  const byProdi = new Map<string, ProdiProgress>();
  const total: ProdiProgress = { prodi: ALL_PRODI_KEY, rows: 0, complete: 0, docs: emptyDocProgress() };
  for (const row of rows) {
    if (!row.is_required) continue;
    const entry = byProdi.get(row.prodi) ?? { prodi: row.prodi, rows: 0, complete: 0, docs: emptyDocProgress() };
    const complete = missingDocs(row).length === 0;
    for (const target of [entry, total]) {
      target.rows += 1;
      if (complete) target.complete += 1;
      for (const doc of PERANGKAT_DOC_TYPES) {
        target.docs[doc].required += 1;
        if (row.documents[doc]) target.docs[doc].submitted += 1;
      }
    }
    byProdi.set(row.prodi, entry);
  }
  return { prodi: [...byProdi.values()].sort((a, b) => a.prodi.localeCompare(b.prodi)), total };
}

/** Semua baris satu prodi, termasuk yang tidak wajib. */
export function rowsForProdi(rows: PerangkatRow[], prodi: string): PerangkatRow[] {
  return rows
    .filter((row) => prodi === ALL_PRODI_KEY || row.prodi === prodi)
    .sort(
      (a, b) =>
        a.prodi.localeCompare(b.prodi) || a.semester - b.semester || a.course_name.localeCompare(b.course_name)
    );
}

export type CompletionFilter = "semua" | "belum" | "lengkap" | "tidak-wajib";

export function filterByCompletion(rows: PerangkatRow[], filter: CompletionFilter): PerangkatRow[] {
  if (filter === "semua") return rows;
  if (filter === "tidak-wajib") return rows.filter((row) => !row.is_required);
  return rows.filter((row) => row.is_required && (missingDocs(row).length === 0) === (filter === "lengkap"));
}

export interface LecturerMissingCourse {
  rowId: string;
  courseName: string;
  prodi: string;
  semester: number;
  docs: PerangkatDocType[];
}

export interface LecturerSummary {
  key: string;
  name: string;
  phone: string | null;
  courses: number;
  sks: number;
  submitted: number;
  required: number;
  missing: LecturerMissingCourse[];
}

export const TEAM_LECTURER_LABEL = "Tim Prodi";

/** Rekap per dosen untuk dokumen yang dipilih; baris tidak wajib dilewati. */
export function summarizeByLecturer(rows: PerangkatRow[], filter: DocFilter): LecturerSummary[] {
  const docs = docsFor(filter);
  const byLecturer = new Map<string, LecturerSummary>();
  for (const row of rows) {
    if (!row.is_required) continue;
    const key = row.lecturer_id ?? `tim:${row.prodi}`;
    const entry = byLecturer.get(key) ?? {
      key,
      name: row.lecturer_name ?? `${TEAM_LECTURER_LABEL} ${row.prodi}`,
      phone: row.lecturer_phone,
      courses: 0,
      sks: 0,
      submitted: 0,
      required: 0,
      missing: [],
    };
    const missing = missingDocs(row, filter);
    entry.courses += 1;
    entry.sks += row.sks;
    entry.required += docs.length;
    entry.submitted += docs.length - missing.length;
    if (missing.length > 0) {
      entry.missing.push({
        rowId: row.id,
        courseName: row.course_name,
        prodi: row.prodi,
        semester: row.semester,
        docs: missing,
      });
    }
    byLecturer.set(key, entry);
  }
  return [...byLecturer.values()].sort(
    (a, b) => b.required - b.submitted - (a.required - a.submitted) || a.name.localeCompare(b.name)
  );
}

/** Teks pengingat untuk disalin ke WhatsApp atau pesan lain. */
export function buildReminderText(lecturer: LecturerSummary, periodLabel: string): string {
  const lines = lecturer.missing.map(
    (m, i) =>
      `${i + 1}. ${m.courseName} (${m.prodi} smt ${m.semester}): ${m.docs.map((d) => DOC_LABELS[d]).join(", ")}`
  );
  return [
    `Yth. ${lecturer.name},`,
    "",
    `Mohon izin mengingatkan, berdasarkan rekap perangkat pembelajaran FTK ${periodLabel}, dokumen berikut belum kami terima:`,
    ...lines,
    "",
    "Terima kasih atas perhatian dan kerja samanya.",
  ].join("\n");
}

/** "0812-3456 789" / "+62812..." → "62812..." untuk tautan wa.me; null bila bukan nomor Indonesia. */
export function toWhatsAppNumber(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("62")) return digits.length >= 10 ? digits : null;
  if (digits.startsWith("0")) return digits.length >= 10 ? `62${digits.slice(1)}` : null;
  return null;
}

/* ---------- Pencocokan nama untuk impor Excel lama ---------- */

/** "Pancasila *)" / "PANCASILA" → "PANCASILA"; diakritik & tanda baca diabaikan. */
export function courseMatchKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

const LEADING_TITLE = /^(DR|DRS|DRA|H|HJ|PROF|IR|KH|K\.H)\.*\s+/;

/** Nama tanpa gelar depan & belakang: "Dr. Zulfi ..., M.A." → "ZULFIZUMALADWIANDRIANI". */
export function lecturerMatchKey(name: string): string {
  let base = name.split(",")[0].toUpperCase().replace(/\s+/g, " ").trim();
  while (LEADING_TITLE.test(base)) base = base.replace(LEADING_TITLE, "");
  return base.replace(/[^A-Z0-9]/g, "");
}

/** "Tim Prodi MPI" / "TEAM PRODI TBIN" → diampu tim, bukan dosen perorangan. */
export function isTeamName(name: string): boolean {
  return /^(TEAM|TIM)\s+PRODI\b/i.test(name.trim());
}

/**
 * Kolom courses.prodi berisi nama lengkap ("Tadris Bahasa Inggris"), sedangkan Excel & tampilan memakai kode.
 * "Tadris Bahasa Inggris" / "S1-TBIG" / "tbig" → "TBIG"; nilai lain dikembalikan apa adanya.
 */
export function toProdiCode(value: string): string {
  const text = value.replace(/\s+/g, " ").trim();
  const code = text.toUpperCase().replace(/^S1\s*-\s*/, "");
  if ((PRODI_ENUM_LIST as string[]).includes(code)) return code;
  const byLabel = PRODI_ENUM_LIST.find((p) => PRODI_LABELS[p].toLowerCase() === text.toLowerCase());
  return byLabel ?? text;
}

/** Isi sel status dari Excel: √ / v / ✓ / ya / 1 dianggap terkumpul. */
export function isSubmittedMark(value: string): boolean | null {
  const text = value.trim().toLowerCase();
  if (!text || text === "-" || text === "0" || text === "belum" || text === "tidak") return false;
  if (/^(√|✓|✔|v|x|ya|ada|sudah|1)$/.test(text)) return true;
  return null;
}
