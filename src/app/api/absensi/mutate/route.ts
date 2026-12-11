import { NextRequest, NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/auth/session";
import { findCatatan, isKategori } from "@/lib/absensi/data";
import { isLatitude, isLongitude } from "@/lib/absensi/geo";
import {
  AbsensiError,
  cleanText,
  errorResponseBody,
  newLinkToken,
  requireAbsensiContext,
  requireMasterAdmin,
  requireUuid,
  toAbsensiError,
} from "@/lib/absensi/server";
import type { AbsensiKategori } from "@/types/absensi";

export const dynamic = "force-dynamic";

const NIPY_PATTERN = /^\d{5,30}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const DEFAULT_JABATAN: Record<AbsensiKategori, string> = { dosen: "Dosen FTK", staf: "Staf FTK" };

type Body = Record<string, unknown>;

interface PesertaInput {
  full_name: string;
  nipy: string | null;
  jabatan: string;
  kategori: AbsensiKategori;
  phone: string | null;
}

function readPeserta(body: Body): PesertaInput {
  const full_name = cleanText(body.full_name, 150);
  if (!full_name) throw new AbsensiError("Nama lengkap wajib diisi.", 400);
  if (!isKategori(body.kategori)) throw new AbsensiError("Kategori harus Dosen atau Staf.", 400);
  const nipy = cleanText(body.nipy, 30).replace(/\s/g, "");
  if (nipy && !NIPY_PATTERN.test(nipy)) throw new AbsensiError("NIPY hanya berisi angka (5–30 digit).", 400);
  return {
    full_name,
    nipy: nipy || null,
    jabatan: cleanText(body.jabatan, 120) || DEFAULT_JABATAN[body.kategori],
    kategori: body.kategori,
    phone: cleanText(body.phone, 40) || null,
  };
}

function readInteger(value: unknown, label: string, min: number, max: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new AbsensiError(`${label} harus angka ${min}–${max}.`, 400);
  return n;
}

function readCoordinate(value: unknown, isValid: (n: number) => boolean, label: string): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!isValid(n)) throw new AbsensiError(`${label} tidak valid.`, 400);
  return Number(n.toFixed(6));
}

export async function POST(request: NextRequest) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403 });

  try {
    const { session, supabase } = await requireAbsensiContext();
    const body = (await request.json().catch(() => ({}))) as Body;
    const now = new Date().toISOString();

    switch (body.action) {
      case "sync_dosen": {
        const [lecturers, existing] = await Promise.all([
          supabase.from("lecturers").select("id, full_name, phone").eq("is_active", true),
          supabase.from("absensi_peserta").select("lecturer_id").not("lecturer_id", "is", null),
        ]);
        if (lecturers.error) throw toAbsensiError(lecturers.error);
        if (existing.error) throw toAbsensiError(existing.error);
        const linked = new Set((existing.data || []).map((r) => (r as { lecturer_id: string }).lecturer_id));
        const missing = ((lecturers.data || []) as { id: string; full_name: string; phone: string | null }[]).filter(
          (l) => !linked.has(l.id)
        );
        if (missing.length > 0) {
          const { error } = await supabase.from("absensi_peserta").insert(
            missing.map((l) => ({
              full_name: l.full_name,
              jabatan: DEFAULT_JABATAN.dosen,
              kategori: "dosen",
              lecturer_id: l.id,
              phone: l.phone,
              link_token: newLinkToken(),
            }))
          );
          if (error) throw toAbsensiError(error);
        }
        return NextResponse.json({
          message: missing.length > 0 ? `${missing.length} dosen dari Data Master ditambahkan.` : "Semua dosen aktif sudah terdaftar.",
        });
      }

      case "add_peserta": {
        const input = readPeserta(body);
        const { error } = await supabase.from("absensi_peserta").insert({ ...input, link_token: newLinkToken() });
        if (error) {
          if (error.code === "23505") throw new AbsensiError("NIPY ini sudah dipakai peserta lain.", 409);
          throw toAbsensiError(error);
        }
        return NextResponse.json({ message: `${input.full_name} ditambahkan. Link absennya siap disalin.` });
      }

      case "update_peserta": {
        const id = requireUuid(body.id, "Peserta");
        const input = readPeserta(body);
        if (typeof body.is_active !== "boolean") throw new AbsensiError("Status aktif tidak valid.", 400);
        const res = await supabase
          .from("absensi_peserta")
          .update({ ...input, is_active: body.is_active, updated_at: now })
          .eq("id", id)
          .select("id");
        if (res.error) {
          if (res.error.code === "23505") throw new AbsensiError("NIPY ini sudah dipakai peserta lain.", 409);
          throw toAbsensiError(res.error);
        }
        if ((res.data || []).length === 0) throw new AbsensiError("Peserta tidak ditemukan.", 404);
        return NextResponse.json({ message: "Data peserta diperbarui." });
      }

      case "rotate_link": {
        const id = requireUuid(body.id, "Peserta");
        const res = await supabase
          .from("absensi_peserta")
          .update({ link_token: newLinkToken(), link_rotated_at: now, updated_at: now })
          .eq("id", id)
          .select("id");
        if (res.error) throw toAbsensiError(res.error);
        if ((res.data || []).length === 0) throw new AbsensiError("Peserta tidak ditemukan.", 404);
        return NextResponse.json({ message: "Link baru dibuat. Link lama sudah tidak bisa dipakai." });
      }

      case "verify_catatan": {
        const id = requireUuid(body.id, "Catatan absen");
        if (body.decision !== "disahkan" && body.decision !== "ditolak") {
          throw new AbsensiError("Keputusan verifikasi tidak dikenal.", 400);
        }
        const catatan = await findCatatan(supabase, id);
        if (catatan.status !== "menunggu") throw new AbsensiError("Absen ini sudah diverifikasi sebelumnya.", 409);
        const res = await supabase
          .from("absensi_catatan")
          .update({ status: body.decision, verified_by: session.fullName, verified_at: now })
          .eq("id", id)
          .eq("status", "menunggu")
          .select("id");
        if (res.error) throw toAbsensiError(res.error);
        if ((res.data || []).length === 0) throw new AbsensiError("Absen ini baru saja diverifikasi staf lain.", 409);
        return NextResponse.json({ message: body.decision === "disahkan" ? "Absen disahkan." : "Absen ditolak." });
      }

      case "save_zona": {
        requireMasterAdmin(session);
        const zona = {
          nama: cleanText(body.nama, 80),
          latitude: readCoordinate(body.latitude, isLatitude, "Latitude"),
          longitude: readCoordinate(body.longitude, isLongitude, "Longitude"),
          radius_m: readInteger(body.radius_m, "Radius", 30, 2000),
          is_active: body.is_active !== false,
          updated_at: now,
        };
        if (!zona.nama) throw new AbsensiError("Nama zona wajib diisi.", 400);
        const res = body.id
          ? await supabase.from("absensi_zona").update(zona).eq("id", requireUuid(body.id, "Zona")).select("id")
          : await supabase.from("absensi_zona").insert(zona).select("id");
        if (res.error) {
          if (res.error.code === "23505") throw new AbsensiError("Nama zona sudah dipakai.", 409);
          throw toAbsensiError(res.error);
        }
        if ((res.data || []).length === 0) throw new AbsensiError("Zona tidak ditemukan.", 404);
        return NextResponse.json({ message: `Zona ${zona.nama} disimpan.` });
      }

      case "delete_zona": {
        requireMasterAdmin(session);
        const { error } = await supabase.from("absensi_zona").delete().eq("id", requireUuid(body.id, "Zona"));
        if (error) throw toAbsensiError(error);
        return NextResponse.json({ message: "Zona dihapus. Catatan absen lama tetap menyimpan nama zonanya." });
      }

      case "save_settings": {
        requireMasterAdmin(session);
        const datang = cleanText(body.staf_batas_datang, 5);
        const pulang = cleanText(body.staf_batas_pulang, 5);
        if (!TIME_PATTERN.test(datang) || !TIME_PATTERN.test(pulang)) {
          throw new AbsensiError("Jam batas harus berformat JJ:MM.", 400);
        }
        const libur = Array.isArray(body.libur_mingguan) ? body.libur_mingguan : null;
        if (!libur || libur.some((d) => !Number.isInteger(d) || (d as number) < 0 || (d as number) > 6)) {
          throw new AbsensiError("Hari libur mingguan tidak valid.", 400);
        }
        const { error } = await supabase.from("absensi_settings").upsert({
          id: 1,
          staf_batas_datang: datang,
          staf_batas_pulang: pulang,
          libur_mingguan: [...new Set(libur as number[])].sort(),
          max_accuracy_m: readInteger(body.max_accuracy_m, "Batas akurasi GPS", 10, 1000),
          foto_retensi_hari: readInteger(body.foto_retensi_hari, "Masa simpan foto", 7, 365),
          updated_at: now,
          updated_by: session.fullName,
        });
        if (error) throw toAbsensiError(error);
        return NextResponse.json({ message: "Aturan absensi disimpan." });
      }

      default:
        throw new AbsensiError("Aksi tidak dikenal.", 400);
    }
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
