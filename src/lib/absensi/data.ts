import type { SupabaseClient } from "@supabase/supabase-js";
import { AbsensiError, toAbsensiError } from "@/lib/absensi/server";
import { byName } from "@/lib/absensi/rekap";
import type {
  AbsensiAdminData,
  AbsensiCatatan,
  AbsensiKategori,
  AbsensiKind,
  AbsensiPeserta,
  AbsensiSettings,
  AbsensiStatus,
  AbsensiZona,
} from "@/types/absensi";

export const PESERTA_SELECT =
  "id, nipy, full_name, jabatan, kategori, lecturer_id, phone, link_token, link_rotated_at, is_active, created_at";
const ZONA_SELECT = "id, nama, latitude, longitude, radius_m, is_active";
const CATATAN_SELECT =
  "id, peserta_id, kind, recorded_at, attendance_date, latitude, longitude, accuracy_m, zona_nama, distance_m, " +
  "status, keterangan, shared_device, photo_path, photo_deleted_at, verified_by, verified_at";
const PAGE_SIZE = 1000;

export const DEFAULT_SETTINGS: AbsensiSettings = {
  staf_batas_datang: "07:55",
  staf_batas_pulang: "13:30",
  libur_mingguan: [5],
  max_accuracy_m: 100,
  foto_retensi_hari: 60,
  updated_at: null,
  updated_by: null,
};

interface RawCatatan {
  id: string;
  peserta_id: string;
  kind: AbsensiKind;
  recorded_at: string;
  attendance_date: string;
  latitude: number | string;
  longitude: number | string;
  accuracy_m: number;
  zona_nama: string | null;
  distance_m: number;
  status: AbsensiStatus;
  keterangan: string | null;
  shared_device: boolean;
  photo_path: string | null;
  photo_deleted_at: string | null;
  verified_by: string | null;
  verified_at: string | null;
}

function toCatatan(raw: RawCatatan): AbsensiCatatan {
  return {
    id: raw.id,
    peserta_id: raw.peserta_id,
    kind: raw.kind,
    recorded_at: raw.recorded_at,
    attendance_date: raw.attendance_date,
    latitude: Number(raw.latitude),
    longitude: Number(raw.longitude),
    accuracy_m: raw.accuracy_m,
    zona_nama: raw.zona_nama,
    distance_m: raw.distance_m,
    status: raw.status,
    keterangan: raw.keterangan,
    shared_device: raw.shared_device,
    has_photo: Boolean(raw.photo_path) && !raw.photo_deleted_at,
    photo_deleted: Boolean(raw.photo_deleted_at),
    verified_by: raw.verified_by,
    verified_at: raw.verified_at,
  };
}

function toZona(raw: AbsensiZona & { latitude: number | string; longitude: number | string }): AbsensiZona {
  return { ...raw, latitude: Number(raw.latitude), longitude: Number(raw.longitude) };
}

export async function loadSettings(supabase: SupabaseClient): Promise<AbsensiSettings> {
  const res = await supabase.from("absensi_settings").select("*").eq("id", 1).maybeSingle();
  if (res.error) throw toAbsensiError(res.error);
  const row = res.data as Record<string, unknown> | null;
  if (!row) return DEFAULT_SETTINGS;
  return {
    staf_batas_datang: String(row.staf_batas_datang).slice(0, 5),
    staf_batas_pulang: String(row.staf_batas_pulang).slice(0, 5),
    libur_mingguan: Array.isArray(row.libur_mingguan) ? row.libur_mingguan.map(Number) : [],
    max_accuracy_m: Number(row.max_accuracy_m),
    foto_retensi_hari: Number(row.foto_retensi_hari),
    updated_at: (row.updated_at as string | null) ?? null,
    updated_by: (row.updated_by as string | null) ?? null,
  };
}

export async function loadZona(supabase: SupabaseClient): Promise<AbsensiZona[]> {
  const res = await supabase.from("absensi_zona").select(ZONA_SELECT).order("nama");
  if (res.error) throw toAbsensiError(res.error);
  return ((res.data || []) as Parameters<typeof toZona>[0][]).map(toZona);
}

export async function loadPeserta(supabase: SupabaseClient): Promise<AbsensiPeserta[]> {
  const res = await supabase.from("absensi_peserta").select(PESERTA_SELECT);
  if (res.error) throw toAbsensiError(res.error);
  return ((res.data || []) as AbsensiPeserta[]).sort(byName);
}

export async function findPesertaByToken(
  supabase: SupabaseClient,
  token: string
): Promise<AbsensiPeserta | null> {
  const res = await supabase.from("absensi_peserta").select(PESERTA_SELECT).eq("link_token", token).maybeSingle();
  if (res.error) throw toAbsensiError(res.error);
  return (res.data as AbsensiPeserta | null) ?? null;
}

/** Catatan pada rentang tanggal, diambil per halaman karena PostgREST membatasi 1.000 baris per permintaan. */
export async function loadCatatanRange(
  supabase: SupabaseClient,
  from: string,
  to: string,
  pesertaId?: string
): Promise<AbsensiCatatan[]> {
  const rows: RawCatatan[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    let query = supabase
      .from("absensi_catatan")
      .select(CATATAN_SELECT)
      .gte("attendance_date", from)
      .lte("attendance_date", to)
      .order("recorded_at")
      .order("id")
      .range(offset, offset + PAGE_SIZE - 1);
    if (pesertaId) query = query.eq("peserta_id", pesertaId);
    const res = await query;
    if (res.error) throw toAbsensiError(res.error);
    const page = (res.data || []) as unknown as RawCatatan[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return rows.map(toCatatan);
}

async function loadMenunggu(supabase: SupabaseClient): Promise<AbsensiCatatan[]> {
  const res = await supabase
    .from("absensi_catatan")
    .select(CATATAN_SELECT)
    .eq("status", "menunggu")
    .order("recorded_at")
    .limit(500);
  if (res.error) throw toAbsensiError(res.error);
  return ((res.data || []) as unknown as RawCatatan[]).map(toCatatan);
}

export async function findCatatan(
  supabase: SupabaseClient,
  id: string
): Promise<{ id: string; status: AbsensiStatus; photo_path: string | null; photo_deleted_at: string | null }> {
  const res = await supabase
    .from("absensi_catatan")
    .select("id, status, photo_path, photo_deleted_at")
    .eq("id", id)
    .maybeSingle();
  if (res.error) throw toAbsensiError(res.error);
  if (!res.data) throw new AbsensiError("Catatan absen tidak ditemukan. Muat ulang halaman.", 404);
  return res.data as { id: string; status: AbsensiStatus; photo_path: string | null; photo_deleted_at: string | null };
}

export async function loadAdminData(
  supabase: SupabaseClient,
  from: string,
  to: string,
  today: string
): Promise<AbsensiAdminData> {
  const [peserta, zona, settings, catatan, menunggu] = await Promise.all([
    loadPeserta(supabase),
    loadZona(supabase),
    loadSettings(supabase),
    loadCatatanRange(supabase, from, to),
    loadMenunggu(supabase),
  ]);
  return { today, from, to, peserta, zona, settings, catatan, menunggu };
}

export const isKategori = (value: unknown): value is AbsensiKategori => value === "dosen" || value === "staf";
export const isKind = (value: unknown): value is AbsensiKind => value === "datang" || value === "pulang";
