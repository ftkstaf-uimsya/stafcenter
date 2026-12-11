import type { SupabaseClient } from "@supabase/supabase-js";
import { getCurrentPeriodKey, parsePeriodKey } from "@/lib/akademik/schedule";
import { isDocType, toProdiCode } from "@/lib/rekap-perangkat/perangkat";
import { PerangkatError, toPerangkatError } from "@/lib/rekap-perangkat/server";
import type { PerangkatDokumen, PerangkatRow, RekapPerangkatData } from "@/types/rekap-perangkat";

const ROW_SELECT =
  "id, course_id, lecturer_id, is_required, note, " +
  "course:courses(name, prodi, semester, sks), " +
  "lecturer:lecturers(full_name, phone), " +
  "documents:perangkat_dokumen(id, doc_type, file_name, file_mime, file_size, submitted_on, recorded_by)";

interface RawRow {
  id: string;
  course_id: string;
  lecturer_id: string | null;
  is_required: boolean;
  note: string | null;
  course: { name: string; prodi: string; semester: number; sks: number } | null;
  lecturer: { full_name: string; phone: string | null } | null;
  documents: PerangkatDokumen[] | null;
}

interface Pair {
  course_id: string;
  lecturer_id: string | null;
}

const pairKey = (pair: Pair) => `${pair.course_id}|${pair.lecturer_id ?? ""}`;

export function assertPeriod(value: unknown): string {
  if (typeof value !== "string" || !parsePeriodKey(value)) {
    throw new PerangkatError("Periode akademik tidak valid.", 400);
  }
  return value;
}

/** Pasangan mata kuliah + dosen unik di jadwal satu periode (kelas paralel digabung). */
async function loadSchedulePairs(supabase: SupabaseClient, period: string): Promise<Map<string, Pair>> {
  const res = await supabase.from("course_schedules").select("course_id, lecturer_id").eq("academic_period", period);
  if (res.error) throw toPerangkatError(res.error);
  const pairs = new Map<string, Pair>();
  for (const pair of (res.data || []) as Pair[]) pairs.set(pairKey(pair), pair);
  return pairs;
}

async function loadPeriods(supabase: SupabaseClient): Promise<Set<string>> {
  const [rekap, jadwal] = await Promise.all([
    supabase.from("perangkat_pengampu").select("academic_period"),
    supabase.from("course_schedules").select("academic_period"),
  ]);
  if (rekap.error) throw toPerangkatError(rekap.error);
  if (jadwal.error) throw toPerangkatError(jadwal.error);
  return new Set(
    [...(rekap.data || []), ...(jadwal.data || [])].map((r) => (r as { academic_period: string }).academic_period)
  );
}

async function loadRows(supabase: SupabaseClient, period: string): Promise<RawRow[]> {
  const res = await supabase.from("perangkat_pengampu").select(ROW_SELECT).eq("academic_period", period);
  if (res.error) throw toPerangkatError(res.error);
  return (res.data || []) as unknown as RawRow[];
}

function toPerangkatRow(raw: RawRow, inSchedule: boolean): PerangkatRow {
  const documents: PerangkatRow["documents"] = {};
  for (const doc of raw.documents || []) {
    if (isDocType(doc.doc_type)) documents[doc.doc_type] = doc;
  }
  return {
    id: raw.id,
    course_id: raw.course_id,
    course_name: raw.course?.name ?? "-",
    prodi: raw.course ? toProdiCode(raw.course.prodi) : "-",
    semester: raw.course?.semester ?? 0,
    sks: raw.course?.sks ?? 0,
    lecturer_id: raw.lecturer_id,
    lecturer_name: raw.lecturer?.full_name ?? null,
    lecturer_phone: raw.lecturer?.phone ?? null,
    is_required: raw.is_required,
    note: raw.note,
    in_schedule: inSchedule,
    documents,
  };
}

const byLecturerThenCourse = (a: PerangkatRow, b: PerangkatRow) =>
  (a.lecturer_name ?? "~").localeCompare(b.lecturer_name ?? "~", "id") ||
  a.prodi.localeCompare(b.prodi) ||
  a.semester - b.semester ||
  a.course_name.localeCompare(b.course_name, "id");

export async function loadRekapPerangkat(
  supabase: SupabaseClient,
  requestedPeriod: string | null
): Promise<RekapPerangkatData> {
  const stored = await loadPeriods(supabase);
  const current = getCurrentPeriodKey();
  const periods = [...new Set([current, ...stored])].sort().reverse();
  const activePeriod =
    requestedPeriod && parsePeriodKey(requestedPeriod)
      ? requestedPeriod
      : stored.has(current) || stored.size === 0
        ? current
        : periods.find((p) => stored.has(p)) || current;

  const [rawRows, pairs] = await Promise.all([loadRows(supabase, activePeriod), loadSchedulePairs(supabase, activePeriod)]);
  const rowKeys = new Set(rawRows.map(pairKey));
  const rows = rawRows.map((raw) => toPerangkatRow(raw, pairs.has(pairKey(raw)))).sort(byLecturerThenCourse);

  return {
    periods: periods.includes(activePeriod) ? periods : [activePeriod, ...periods],
    activePeriod,
    rows,
    pendingSync: [...pairs.keys()].filter((key) => !rowKeys.has(key)).length,
  };
}

/** Baris rekap lengkap (dengan dokumen) untuk ekspor & impor satu periode. */
export async function loadRowsForPeriod(supabase: SupabaseClient, period: string): Promise<PerangkatRow[]> {
  const [rawRows, pairs] = await Promise.all([loadRows(supabase, period), loadSchedulePairs(supabase, period)]);
  return rawRows.map((raw) => toPerangkatRow(raw, pairs.has(pairKey(raw)))).sort(byLecturerThenCourse);
}

/**
 * Tambahkan pasangan jadwal yang belum ada di rekap. Tidak pernah menghapus baris lama,
 * karena baris itu bisa sudah punya dokumen terkumpul. Baris Tim Prodi bawaannya tidak wajib.
 */
export async function syncFromJadwal(supabase: SupabaseClient, period: string): Promise<number> {
  const [pairs, existing] = await Promise.all([
    loadSchedulePairs(supabase, period),
    supabase.from("perangkat_pengampu").select("course_id, lecturer_id").eq("academic_period", period),
  ]);
  if (existing.error) throw toPerangkatError(existing.error);
  const existingKeys = new Set(((existing.data || []) as Pair[]).map(pairKey));
  const missing = [...pairs.values()].filter((pair) => !existingKeys.has(pairKey(pair)));
  if (missing.length === 0) return 0;

  const { error } = await supabase.from("perangkat_pengampu").insert(
    missing.map((pair) => ({
      academic_period: period,
      course_id: pair.course_id,
      lecturer_id: pair.lecturer_id,
      is_required: pair.lecturer_id !== null,
    }))
  );
  if (error) throw toPerangkatError(error);
  return missing.length;
}

export interface StoredDokumen {
  id: string;
  file_path: string | null;
}

export async function findDokumen(
  supabase: SupabaseClient,
  pengampuId: string,
  docType: string
): Promise<StoredDokumen | null> {
  const res = await supabase
    .from("perangkat_dokumen")
    .select("id, file_path")
    .eq("pengampu_id", pengampuId)
    .eq("doc_type", docType)
    .maybeSingle();
  if (res.error) throw toPerangkatError(res.error);
  return (res.data as StoredDokumen | null) ?? null;
}

export async function findPengampu(
  supabase: SupabaseClient,
  id: string
): Promise<{ id: string; academic_period: string; prodi: string }> {
  const res = await supabase
    .from("perangkat_pengampu")
    .select("id, academic_period, course:courses(prodi)")
    .eq("id", id)
    .maybeSingle();
  if (res.error) throw toPerangkatError(res.error);
  const row = res.data as unknown as { id: string; academic_period: string; course: { prodi: string } | null } | null;
  if (!row) throw new PerangkatError("Baris rekap tidak ditemukan. Muat ulang halaman.", 404);
  return { id: row.id, academic_period: row.academic_period, prodi: row.course ? toProdiCode(row.course.prodi) : "LAINNYA" };
}
