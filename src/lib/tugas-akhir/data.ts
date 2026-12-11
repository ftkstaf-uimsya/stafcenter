import type { SupabaseClient } from "@supabase/supabase-js";
import { canAccessPage } from "@/lib/auth/permissions";
import type { SessionStaffPayload } from "@/lib/auth/session";
import { isSyaratKey } from "@/lib/tugas-akhir/requirements";
import { toTaError } from "@/lib/tugas-akhir/server";
import type {
  SyaratKey,
  TaBerkas,
  TaBootstrap,
  TaMahasiswa,
  TaPendaftaran,
  TugasAkhirData,
} from "@/types/tugas-akhir";

export const MAHASISWA_INPUT_SELECT =
  "nim, nis, nama, tahun_masuk, prodi, jenis_ta, judul, ujian_seminar, revisi_seminar, ujian_ta, revisi_ta, validasi_ijazah, komentar";
const PENDAFTARAN_SELECT =
  "id, jenis_ujian, status, berkas, catatan, diperiksa_oleh, diperiksa_at, created_at, " +
  "mahasiswa:ta_mahasiswa(id, nim, nis, nama, tahun_masuk, prodi)";

export type BerkasMap = Partial<Record<SyaratKey, TaBerkas>>;

const PAGE_SIZE = 1000;

interface PageResult {
  data: unknown;
  error: { message?: string; code?: string } | null;
}

/** PostgREST membatasi 1000 baris per permintaan, jadi ambil semua halaman. */
async function fetchAll<T>(fetchPage: (from: number, to: number) => PromiseLike<PageResult>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await fetchPage(from, from + PAGE_SIZE - 1);
    if (error) throw toTaError(error);
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

export function loadMahasiswa(supabase: SupabaseClient): Promise<TaMahasiswa[]> {
  return fetchAll<TaMahasiswa>((from, to) =>
    supabase.from("ta_mahasiswa").select(`id, ${MAHASISWA_INPUT_SELECT}`).order("nama").order("id").range(from, to)
  );
}

async function loadPendaftaran(supabase: SupabaseClient): Promise<TaPendaftaran[]> {
  const rows = await fetchAll<Omit<TaPendaftaran, "berkas"> & { berkas: BerkasMap }>((from, to) =>
    supabase.from("ta_pendaftaran").select(PENDAFTARAN_SELECT).order("created_at").order("id").range(from, to)
  );
  return rows.map((row) => {
    const berkas: TaPendaftaran["berkas"] = {};
    for (const [key, file] of Object.entries(row.berkas)) {
      if (isSyaratKey(key)) berkas[key] = { name: file.name, size: file.size };
    }
    return { ...row, berkas };
  });
}

export async function loadTugasAkhir(supabase: SupabaseClient, session: SessionStaffPayload): Promise<TugasAkhirData> {
  const [mahasiswa, pendaftaran] = await Promise.all([
    canAccessPage(session, "ta-rekap") ? loadMahasiswa(supabase) : [],
    canAccessPage(session, "ta-pendaftaran") ? loadPendaftaran(supabase) : [],
  ]);
  return { mahasiswa, pendaftaran };
}

async function countMenunggu(supabase: SupabaseClient): Promise<number> {
  // Bukan head:true karena respons HEAD tidak membawa kode galat saat tabel belum ada.
  const { count, error } = await supabase
    .from("ta_pendaftaran")
    .select("id", { count: "exact" })
    .eq("status", "menunggu")
    .limit(1);
  if (error) throw toTaError(error);
  return count ?? 0;
}

/** null bila tabel belum ada, agar halaman lain tetap bisa dimuat sebelum migrasi dijalankan. */
export async function loadTaBootstrap(
  supabase: SupabaseClient,
  session: SessionStaffPayload
): Promise<TaBootstrap | null> {
  try {
    const [mahasiswa, menunggu] = await Promise.all([
      canAccessPage(session, "ta-rekap")
        ? fetchAll<TaBootstrap["mahasiswa"][number]>((from, to) =>
            supabase.from("ta_mahasiswa").select("id, nim, nama, judul").order("nama").order("id").range(from, to)
          )
        : [],
      canAccessPage(session, "ta-pendaftaran") ? countMenunggu(supabase) : 0,
    ]);
    return { mahasiswa, menunggu };
  } catch (error) {
    console.error("[tugas-akhir/bootstrap]", error instanceof Error ? error.message : error);
    return null;
  }
}
