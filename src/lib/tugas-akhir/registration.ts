import type { SupabaseClient } from "@supabase/supabase-js";
import { matchesFileSignature } from "@/lib/media/file-signature";
import type { BerkasMap } from "@/lib/tugas-akhir/data";
import {
  BERKAS_INVALID_MESSAGE,
  BERKAS_MIME,
  JENIS_UJIAN,
  SYARAT_BERKAS,
  isJenisUjian,
  isProdi,
  isValidBerkas,
} from "@/lib/tugas-akhir/requirements";
import { TA_BUCKET, TaError, toTaError } from "@/lib/tugas-akhir/server";
import { InputError, parseNama, parseNomorInduk, parseTahunMasuk } from "@/lib/tugas-akhir/validate";
import type { ProdiCode } from "@/types/sarpras";
import type { JenisUjian, SyaratKey } from "@/types/tugas-akhir";

const TMP_PATH = /^tmp\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.jpg)$/;

export const newTmpPath = () => `tmp/${crypto.randomUUID()}.jpg`;

interface UploadedFile {
  key: SyaratKey;
  label: string;
  tmpPath: string;
  fileName: string;
  name: string;
}

interface Registration {
  jenisUjian: JenisUjian;
  nim: string;
  nis: string;
  nama: string;
  tahunMasuk: number;
  prodi: ProdiCode;
  files: UploadedFile[];
}

export function parseRegistration(raw: unknown): Registration {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (!isJenisUjian(data.jenis_ujian)) throw new InputError("Jenis ujian tidak dikenal.");
  if (!isProdi(data.prodi)) throw new InputError("Program studi wajib dipilih.");

  const uploaded = (data.berkas && typeof data.berkas === "object" ? data.berkas : {}) as Record<
    string,
    { path?: unknown; name?: unknown } | null | undefined
  >;
  const files = SYARAT_BERKAS.map(({ key, label }): UploadedFile => {
    const entry = uploaded[key];
    const tmpPath = typeof entry?.path === "string" ? entry.path : "";
    const fileName = TMP_PATH.exec(tmpPath)?.[1];
    if (!fileName) throw new InputError(`Berkas "${label}" belum diunggah.`);
    const name = typeof entry?.name === "string" ? entry.name.slice(0, 200) : `${key}.jpg`;
    return { key, label, tmpPath, fileName, name };
  });
  if (new Set(files.map((f) => f.tmpPath)).size !== files.length) {
    throw new InputError("Setiap syarat wajib memakai berkas tersendiri.");
  }

  return {
    jenisUjian: data.jenis_ujian,
    nim: parseNomorInduk(data.nim, "NIM"),
    nis: parseNomorInduk(data.nis, "NIS"),
    nama: parseNama(data.nama),
    tahunMasuk: parseTahunMasuk(data.tahun_masuk),
    prodi: data.prodi,
    files,
  };
}

/**
 * NIS adalah kata sandi halaman cek status, jadi pendaftaran publik tidak boleh menggantinya:
 * tanpa cek ini, orang lain cukup tahu NIM untuk mengambil alih data mahasiswa.
 */
async function findExistingId(supabase: SupabaseClient, reg: Registration): Promise<string | null> {
  const { data, error } = await supabase.from("ta_mahasiswa").select("id, nis").eq("nim", reg.nim).maybeSingle();
  if (error) throw toTaError(error);
  if (data && data.nis !== reg.nis) {
    throw new TaError("NIM ini sudah terdaftar dengan NIS berbeda. Periksa kembali atau hubungi staf fakultas.", 409);
  }
  return data?.id ?? null;
}

async function checkFile(supabase: SupabaseClient, file: UploadedFile): Promise<number> {
  const { data, error } = await supabase.storage.from(TA_BUCKET).download(file.tmpPath);
  if (error || !data) throw new InputError(`Berkas "${file.label}" tidak ditemukan. Unggah ulang.`);
  const buffer = Buffer.from(await data.arrayBuffer());
  if (!isValidBerkas(file.fileName, buffer.length) || !matchesFileSignature(buffer, BERKAS_MIME)) {
    throw new InputError(`${file.label}: ${BERKAS_INVALID_MESSAGE}`);
  }
  return buffer.length;
}

async function saveMahasiswa(supabase: SupabaseClient, reg: Registration, existingId: string | null): Promise<string> {
  const identity = {
    nama: reg.nama,
    tahun_masuk: reg.tahunMasuk,
    prodi: reg.prodi,
    jenis_ta: JENIS_UJIAN[reg.jenisUjian].jenisTa,
    updated_at: new Date().toISOString(),
  };
  const table = supabase.from("ta_mahasiswa");
  const { data, error } = await (existingId
    ? table.update(identity).eq("id", existingId)
    : table.insert({ ...identity, nim: reg.nim, nis: reg.nis })
  )
    .select("id")
    .single();
  if (error) throw toTaError(error);
  return data.id;
}

/** Objek Storage & mahasiswa baru dibersihkan bila salah satu langkah gagal, agar tidak ada data setengah jadi. */
export async function submitRegistration(supabase: SupabaseClient, reg: Registration): Promise<void> {
  const existingId = await findExistingId(supabase, reg);
  const sizes = await Promise.all(reg.files.map((file) => checkFile(supabase, file)));

  const bucket = supabase.storage.from(TA_BUCKET);
  const folder = `${reg.tahunMasuk}/${reg.prodi}/${reg.nim}`;
  let mahasiswaId: string | null = null;
  try {
    const berkas: BerkasMap = {};
    // allSettled: pembersihan di bawah baru berjalan setelah semua pemindahan berhenti.
    const moves = await Promise.allSettled(
      reg.files.map(async (file, i) => {
        const path = `${folder}/${file.fileName}`;
        const { error } = await bucket.move(file.tmpPath, path);
        if (error) throw new TaError(`Gagal menyimpan berkas "${file.label}": ${error.message}`, 500);
        berkas[file.key] = { path, name: file.name, mime: BERKAS_MIME, size: sizes[i] };
      })
    );
    const failed = moves.find((m) => m.status === "rejected");
    if (failed) throw failed.reason;
    mahasiswaId = await saveMahasiswa(supabase, reg, existingId);
    const { error } = await supabase
      .from("ta_pendaftaran")
      .insert({ mahasiswa_id: mahasiswaId, jenis_ujian: reg.jenisUjian, berkas });
    if (error) throw toTaError(error);
  } catch (error) {
    await bucket.remove(reg.files.flatMap((f) => [f.tmpPath, `${folder}/${f.fileName}`]));
    if (mahasiswaId && !existingId) await supabase.from("ta_mahasiswa").delete().eq("id", mahasiswaId);
    throw error;
  }
}
