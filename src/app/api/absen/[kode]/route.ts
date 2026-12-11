import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/auth/session";
import { findPesertaByToken, isKind, loadCatatanRange, loadSettings, loadZona } from "@/lib/absensi/data";
import { isLatitude, isLongitude, matchZone } from "@/lib/absensi/geo";
import { jadwalDayOf, loadJadwalMengajar } from "@/lib/absensi/jadwal";
import { matchesFileSignature } from "@/lib/media/file-signature";
import {
  ABSENSI_BUCKET,
  AbsensiError,
  MAX_PHOTO_BYTES,
  RATE_LIMITS,
  cleanText,
  clientIp,
  enforceRateLimit,
  publicErrorResponseBody,
  requireLinkToken,
  requireSupabase,
  toAbsensiError,
} from "@/lib/absensi/server";
import { KIND_LABELS, addDays, holidayName, indexCatatan, jakartaDate, jakartaTime, nextKind } from "@/lib/absensi/rekap";
import type { AbsenPublicData, AbsenPublicDay, AbsenPublicEntry, AbsenSubmitResult, AbsensiCatatan } from "@/types/absensi";

export const dynamic = "force-dynamic";

const DEVICE_COOKIE = "ftkuimsya_absen_perangkat";
const DEVICE_COOKIE_MAX_AGE = 400 * 24 * 60 * 60;
const MIN_KETERANGAN = 5;
const MAX_KETERANGAN = 300;
const HISTORY_DAYS = 7;
const PUBLIC_HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };

type RouteContext = { params: Promise<{ kode: string }> };

const NOT_FOUND = "Link absen tidak dikenal atau sudah diganti. Minta link terbaru ke admin fakultas.";

async function requireActivePeserta(request: NextRequest, context: RouteContext, rule: keyof typeof RATE_LIMITS) {
  const supabase = requireSupabase();
  await enforceRateLimit(supabase, RATE_LIMITS[rule], clientIp(request));
  const token = requireLinkToken((await context.params).kode);
  const peserta = await findPesertaByToken(supabase, token);
  if (!peserta || !peserta.is_active) throw new AbsensiError(NOT_FOUND, 404);
  return { supabase, peserta };
}

function toEntry(catatan: AbsensiCatatan | null): AbsenPublicEntry | null {
  return catatan ? { time: jakartaTime(catatan.recorded_at), status: catatan.status, zona_nama: catatan.zona_nama } : null;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { supabase, peserta } = await requireActivePeserta(request, context, "lookup");
    const now = new Date();
    const today = jakartaDate(now);
    const [settings, catatan, zona, jadwal] = await Promise.all([
      loadSettings(supabase),
      loadCatatanRange(supabase, addDays(today, -(HISTORY_DAYS - 1)), today, peserta.id),
      loadZona(supabase),
      peserta.lecturer_id
        ? loadJadwalMengajar(supabase, { lecturerId: peserta.lecturer_id, day: jadwalDayOf(today), now })
        : Promise.resolve([]),
    ]);
    const days = indexCatatan(catatan).get(peserta.id);
    const toDay = (date: string): AbsenPublicDay => {
      const day = days?.get(date);
      return { date, datang: toEntry(day?.datang ?? null), pulang: toEntry(day?.pulang ?? null) };
    };
    const todayRecord = toDay(today);
    const history = Array.from({ length: HISTORY_DAYS }, (_, i) => toDay(addDays(today, -i))).filter(
      (day) => day.datang || day.pulang
    );

    return NextResponse.json<AbsenPublicData>(
      {
        peserta: { full_name: peserta.full_name, nipy: peserta.nipy, jabatan: peserta.jabatan, kategori: peserta.kategori },
        serverTime: now.toISOString(),
        today: todayRecord,
        holiday: holidayName(today, settings.libur_mingguan),
        nextKind: nextKind(todayRecord),
        history,
        zona: zona
          .filter((z) => z.is_active)
          .map(({ nama, latitude, longitude, radius_m, is_active }) => ({ nama, latitude, longitude, radius_m, is_active })),
        jadwal: jadwal.map(({ start, end, course_name, room, kampus }) => ({ start, end, course_name, room, kampus })),
      },
      { headers: PUBLIC_HEADERS }
    );
  } catch (error) {
    const { body, status } = publicErrorResponseBody(error);
    return NextResponse.json(body, { status, headers: PUBLIC_HEADERS });
  }
}

function readNumber(form: FormData, key: string): number {
  const raw = form.get(key);
  return typeof raw === "string" && raw.trim() !== "" ? Number(raw) : Number.NaN;
}

export async function POST(request: NextRequest, context: RouteContext) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403 });

  try {
    const { supabase, peserta } = await requireActivePeserta(request, context, "submit");
    const form = await request.formData();
    const kind = form.get("kind");
    const latitude = readNumber(form, "latitude");
    const longitude = readNumber(form, "longitude");
    const accuracy = readNumber(form, "accuracy");
    const photo = form.get("foto");

    if (!isKind(kind)) throw new AbsensiError("Pilih jenis absen: Datang atau Pulang.", 400);
    if (!isLatitude(latitude) || !isLongitude(longitude) || !Number.isFinite(accuracy) || accuracy < 0) {
      throw new AbsensiError("Lokasi belum terbaca. Nyalakan GPS/lokasi lalu tekan Perbarui Lokasi.", 400);
    }
    if (!(photo instanceof File) || photo.size === 0) throw new AbsensiError("Bukti foto absensi wajib diambil.", 400);
    if (photo.size > MAX_PHOTO_BYTES) throw new AbsensiError("Ukuran foto terlalu besar. Ambil ulang fotonya.", 400);
    const buffer = Buffer.from(await photo.arrayBuffer());
    if (!matchesFileSignature(buffer, "image/jpeg")) {
      throw new AbsensiError("Foto tidak dikenali sebagai JPEG. Ambil ulang foto dari kamera.", 400);
    }

    // Waktu server menjadi satu-satunya sumber waktu absen; jam di HP tidak dipakai.
    const now = new Date();
    const today = jakartaDate(now);
    const [settings, zones, todayCatatan] = await Promise.all([
      loadSettings(supabase),
      loadZona(supabase),
      loadCatatanRange(supabase, today, today, peserta.id),
    ]);

    if (accuracy > settings.max_accuracy_m) {
      throw new AbsensiError(
        `Akurasi lokasi masih ±${Math.round(accuracy)} m (batas ${settings.max_accuracy_m} m). Pindah ke tempat terbuka, tunggu sebentar, lalu tekan Perbarui Lokasi.`,
        422,
        "AKURASI"
      );
    }
    if (todayCatatan.some((c) => c.kind === kind)) {
      throw new AbsensiError(`Absen ${KIND_LABELS[kind].toLowerCase()} hari ini sudah tercatat.`, 409);
    }
    if (kind === "pulang" && !todayCatatan.some((c) => c.kind === "datang")) {
      throw new AbsensiError("Absen datang hari ini belum tercatat. Kirim absen datang terlebih dahulu.", 409);
    }

    const match = matchZone(zones, latitude, longitude);
    const distance = Number.isFinite(match.distance) ? Math.round(match.distance) : 0;
    const keterangan = cleanText(form.get("keterangan"), MAX_KETERANGAN);
    if (!match.inside && keterangan.length < MIN_KETERANGAN) {
      const where = match.zona ? `±${distance} m dari ${match.zona.nama}` : "di luar zona kampus";
      throw new AbsensiError(
        `Lokasi Anda ${where}, di luar zona absen. Tulis keterangan (misalnya dinas luar) agar admin bisa memverifikasi.`,
        422,
        "LUAR_ZONA"
      );
    }

    const deviceId = request.cookies.get(DEVICE_COOKIE)?.value || crypto.randomUUID();
    const deviceHash = crypto.createHash("sha256").update(deviceId).digest("hex");
    const shared = await supabase
      .from("absensi_catatan")
      .select("id", { count: "exact", head: true })
      .eq("attendance_date", today)
      .eq("device_hash", deviceHash)
      .neq("peserta_id", peserta.id);
    if (shared.error) throw toAbsensiError(shared.error);

    const path = `${today.slice(0, 7)}/${peserta.id}/${crypto.randomUUID()}.jpg`;
    const upload = await supabase.storage
      .from(ABSENSI_BUCKET)
      .upload(path, buffer, { contentType: "image/jpeg", upsert: false });
    if (upload.error) throw new AbsensiError(`Gagal menyimpan foto: ${upload.error.message}`, 500);

    const status = match.inside ? "sah" : "menunggu";
    const { error } = await supabase.from("absensi_catatan").insert({
      peserta_id: peserta.id,
      kind,
      recorded_at: now.toISOString(),
      attendance_date: today,
      latitude: Number(latitude.toFixed(6)),
      longitude: Number(longitude.toFixed(6)),
      accuracy_m: Math.round(accuracy),
      zona_id: match.zona?.id ?? null,
      zona_nama: match.zona?.nama ?? null,
      distance_m: distance,
      status,
      keterangan: keterangan || null,
      shared_device: (shared.count ?? 0) > 0,
      device_hash: deviceHash,
      photo_path: path,
    });
    if (error) {
      await supabase.storage.from(ABSENSI_BUCKET).remove([path]);
      if (error.code === "23505") {
        throw new AbsensiError(`Absen ${KIND_LABELS[kind].toLowerCase()} hari ini sudah tercatat.`, 409);
      }
      throw toAbsensiError(error);
    }

    const time = jakartaTime(now);
    const result: AbsenSubmitResult = {
      message:
        status === "sah"
          ? `Absen ${KIND_LABELS[kind].toLowerCase()} pukul ${time} WIB tercatat di ${match.zona?.nama}.`
          : `Absen ${KIND_LABELS[kind].toLowerCase()} pukul ${time} WIB tercatat dan menunggu verifikasi admin.`,
      status,
      zona_nama: match.zona?.nama ?? null,
      distance_m: distance,
      time,
    };
    const response = NextResponse.json(result, { status: 201, headers: PUBLIC_HEADERS });
    response.cookies.set({
      name: DEVICE_COOKIE,
      value: deviceId,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: DEVICE_COOKIE_MAX_AGE,
    });
    return response;
  } catch (error) {
    const { body, status } = publicErrorResponseBody(error);
    return NextResponse.json(body, { status, headers: PUBLIC_HEADERS });
  }
}
