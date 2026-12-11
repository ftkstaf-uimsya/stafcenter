"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BookOpen, Camera, CheckCircle2, Clock, LocateFixed, MapPin, Send } from "lucide-react";
import { compressPhotoIfNeeded } from "@/lib/media/compress-image";
import { KIND_LABELS, formatLongDate, jakartaDate, jakartaTime } from "@/lib/absensi/rekap";
import { detectKampus, jadwalHint, kampusMengajar, type LokasiTerdeteksi } from "@/lib/absensi/sesi";
import { CameraPhotoModal } from "@/components/ui/camera-photo-modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoadingStateView } from "@/components/ui/data-states";
import { FormError, TextArea } from "@/components/inventaris-ftk/shared";
import { PUBLIC_CARD_CLASS, PublicPage } from "@/components/tugas-akhir/shared";
import { AbsensiStatusBadge } from "@/components/absensi/status-badge";
import type { AbsenJadwal, AbsenPublicData, AbsenPublicEntry, AbsenSubmitResult, AbsensiKind } from "@/types/absensi";

// Swafoto cukup jelas di 720 px; hasilnya ±40–80 KB sehingga hemat kuota penyimpanan.
const PHOTO_MAX_DIMENSION = 720;
const PHOTO_QUALITY = 0.7;
const KINDS: AbsensiKind[] = ["datang", "pulang"];

interface Location {
  latitude: number;
  longitude: number;
  accuracy: number;
}

type LocationState = { kind: "idle" } | { kind: "reading" } | { kind: "ready"; value: Location } | { kind: "error"; message: string };

class AbsenRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string
  ) {
    super(message);
  }
}

async function readResponse<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as T & { error?: string; code?: string };
  if (!res.ok) throw new AbsenRequestError(body.error || `Permintaan gagal (HTTP ${res.status}).`, res.status, body.code);
  return body;
}

function geolocationMessage(error: GeolocationPositionError): string {
  if (error.code === error.PERMISSION_DENIED) {
    return "Izin lokasi ditolak. Buka pengaturan situs di browser, izinkan Lokasi, lalu tekan Perbarui Lokasi.";
  }
  if (error.code === error.TIMEOUT) return "Lokasi belum terbaca. Pindah ke tempat terbuka lalu tekan Perbarui Lokasi.";
  return "Lokasi tidak tersedia. Pastikan GPS/lokasi di HP menyala lalu tekan Perbarui Lokasi.";
}

function EntryLine({ kind, entry }: { kind: AbsensiKind; entry: AbsenPublicEntry | null }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="w-14 text-slate-600 dark:text-slate-400">{KIND_LABELS[kind]}</span>
      {entry ? (
        <>
          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{entry.time}</span>
          <span className="text-slate-600 dark:text-slate-400">{entry.zona_nama ?? "Luar zona"}</span>
          <AbsensiStatusBadge status={entry.status} />
        </>
      ) : (
        <span className="text-slate-500 dark:text-slate-400">Belum</span>
      )}
    </div>
  );
}

function JadwalHariIni({ jadwal, hint }: { jadwal: AbsenJadwal[]; hint: string | null }) {
  return (
    <section aria-label="Jadwal mengajar hari ini" className="space-y-2 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
      <p className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
        <BookOpen className="w-4 h-4" aria-hidden="true" />
        Jadwal Mengajar Hari Ini
      </p>
      {jadwal.length === 0 ? (
        <p className="text-xs text-slate-600 dark:text-slate-400">Tidak ada jadwal mengajar hari ini di Jadwal Kuliah.</p>
      ) : (
        <ul className="space-y-1">
          {jadwal.map((j) => (
            <li key={`${j.start}-${j.course_name}-${j.room ?? ""}`} className="text-xs text-slate-800 dark:text-slate-200">
              <span className="font-mono font-semibold">
                {j.start}–{j.end}
              </span>{" "}
              {j.course_name}
              <span className="text-slate-600 dark:text-slate-400">
                {[j.room ? ` · Ruang ${j.room}` : "", j.kampus ? ` · ${j.kampus}` : ""].join("")}
              </span>
            </li>
          ))}
        </ul>
      )}
      {hint ? <p className="text-xs font-semibold text-campus-navy dark:text-sky-300">{hint}</p> : null}
    </section>
  );
}

function LokasiStatus({ lokasi, kampusJadwal }: { lokasi: LokasiTerdeteksi; kampusJadwal: string[] }) {
  if (!lokasi.nama) return null;
  const beda = lokasi.inside && kampusJadwal.length > 0 && !kampusJadwal.includes(lokasi.nama);
  return (
    <div
      className={`p-3 rounded-lg border text-sm ${
        lokasi.inside
          ? "border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-100"
          : "border-amber-400 bg-amber-50 text-amber-950 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100"
      }`}
    >
      <p className="flex items-center gap-2 font-semibold">
        <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
        {lokasi.inside ? `Anda di ${lokasi.nama}` : `Di luar zona kampus · ${lokasi.distance} m dari ${lokasi.nama}`}
      </p>
      {!lokasi.inside ? <p className="mt-1 text-xs">Absen tetap bisa dikirim dengan keterangan, lalu diverifikasi admin.</p> : null}
      {beda ? <p className="mt-1 text-xs">Jadwal mengajar Anda hari ini di {kampusJadwal.join(" dan ")}.</p> : null}
    </div>
  );
}

export function AbsenForm({ kode }: { kode: string }) {
  const [data, setData] = useState<AbsenPublicData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [clockOffset, setClockOffset] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const [kind, setKind] = useState<AbsensiKind | null>(null);
  const [location, setLocation] = useState<LocationState>({ kind: "idle" });
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [needKeterangan, setNeedKeterangan] = useState(false);
  const [keterangan, setKeterangan] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [result, setResult] = useState<AbsenSubmitResult | null>(null);
  const endpoint = `/api/absen/${encodeURIComponent(kode)}`;

  const load = useCallback(async () => {
    try {
      const body = await readResponse<AbsenPublicData>(await fetch(endpoint, { cache: "no-store" }));
      setData(body);
      setKind(body.nextKind);
      setClockOffset(Date.parse(body.serverTime) - Date.now());
      setLoadError("");
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Gagal memuat form absen.");
    }
  }, [endpoint]);

  const readLocation = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocation({ kind: "error", message: "Browser ini tidak mendukung pembacaan lokasi. Buka link dengan Chrome atau Safari." });
      return;
    }
    setLocation({ kind: "reading" });
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        setLocation({
          kind: "ready",
          value: { latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy },
        }),
      (error) => setLocation({ kind: "error", message: geolocationMessage(error) }),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 }
    );
  }, []);

  useEffect(() => {
    void load();
    readLocation();
  }, [load, readLocation]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date(Date.now() + clockOffset)), 1000);
    return () => window.clearInterval(timer);
  }, [clockOffset]);

  useEffect(() => {
    if (!photo) {
      setPhotoUrl(null);
      return;
    }
    const url = URL.createObjectURL(photo);
    setPhotoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitError("");
    if (!kind) return setSubmitError("Pilih jenis absen: Datang atau Pulang.");
    if (!photo) return setSubmitError("Ambil bukti foto absensi terlebih dahulu.");
    if (location.kind !== "ready") return setSubmitError("Lokasi belum terbaca. Tekan Perbarui Lokasi.");

    setSubmitting(true);
    try {
      const compressed = await compressPhotoIfNeeded(photo, PHOTO_MAX_DIMENSION, PHOTO_QUALITY, 0);
      const form = new FormData();
      form.append("kind", kind);
      form.append("latitude", String(location.value.latitude));
      form.append("longitude", String(location.value.longitude));
      form.append("accuracy", String(location.value.accuracy));
      form.append("keterangan", keterangan);
      form.append("foto", compressed);
      const body = await readResponse<AbsenSubmitResult>(await fetch(endpoint, { method: "POST", body: form }));
      setResult(body);
      setPhoto(null);
      setKeterangan("");
      setNeedKeterangan(false);
      await load();
    } catch (error) {
      if (error instanceof AbsenRequestError && error.code === "LUAR_ZONA") setNeedKeterangan(true);
      setSubmitError(error instanceof Error ? error.message : "Absen gagal dikirim. Coba lagi.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loadError && !data) {
    return (
      <PublicPage title="Daftar Hadir Harian">
        <div className={PUBLIC_CARD_CLASS}>
          <FormError message={loadError} />
        </div>
      </PublicPage>
    );
  }
  if (!data) {
    return (
      <PublicPage title="Daftar Hadir Harian">
        <LoadingStateView message="Memuat form absen..." />
      </PublicPage>
    );
  }

  const today = jakartaDate(now);
  const done = data.nextKind === null;
  const isDosen = data.peserta.kategori === "dosen";
  const lokasi = location.kind === "ready" ? detectKampus(data.zona, location.value.latitude, location.value.longitude) : null;

  return (
    <PublicPage title="Daftar Hadir Harian">
      {result ? (
        <div
          role="status"
          className="flex items-start gap-3 p-4 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-100"
        >
          <CheckCircle2 className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
          <p className="text-sm font-medium">{result.message}</p>
        </div>
      ) : null}

      <form onSubmit={(e) => void submit(e)} className={`${PUBLIC_CARD_CLASS} space-y-5`} noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input label="NIPY" value={data.peserta.nipy ?? "-"} readOnly className="font-mono" />
          <Input label="Jabatan" value={data.peserta.jabatan} readOnly />
          <div className="sm:col-span-2">
            <Input label="Nama" value={data.peserta.full_name} readOnly />
          </div>
        </div>

        <fieldset className="space-y-2" disabled={done || submitting}>
          <legend className="text-sm font-medium text-slate-900 dark:text-slate-100">Absensi *</legend>
          <div className="grid grid-cols-2 gap-2">
            {KINDS.map((option) => {
              const recorded = data.today[option] !== null;
              return (
                <label
                  key={option}
                  className={`flex items-center gap-2.5 min-h-[48px] px-3 rounded-lg border text-sm font-semibold transition-colors duration-150 ${
                    kind === option
                      ? "border-campus-navy bg-campus-navySoft text-campus-navy dark:border-sky-400 dark:bg-sky-950/40 dark:text-sky-200"
                      : "border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200"
                  } ${recorded ? "opacity-60" : "cursor-pointer"}`}
                >
                  <input
                    type="radio"
                    name="kind"
                    value={option}
                    checked={kind === option}
                    disabled={recorded}
                    onChange={() => setKind(option)}
                    className="w-4 h-4 accent-[#1E3A5F]"
                  />
                  {KIND_LABELS[option]}
                  {recorded ? <span className="ml-auto text-xs font-normal">sudah</span> : null}
                </label>
              );
            })}
          </div>
        </fieldset>

        {isDosen ? <JadwalHariIni jadwal={data.jadwal} hint={jadwalHint(data.jadwal, data.today, jakartaTime(now))} /> : null}

        <div className="space-y-2">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Bukti Foto Absensi *</p>
          {photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photoUrl} alt="Pratinjau foto absensi" className="w-40 h-40 object-cover rounded-lg border border-slate-300 dark:border-slate-700" />
          ) : null}
          <Button type="button" variant="outline" onClick={() => setCameraOpen(true)} disabled={done || submitting}>
            <Camera className="w-4 h-4" aria-hidden="true" />
            {photo ? "Foto Ulang" : "Ambil Foto"}
          </Button>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Koordinat Lokasi Absensi</p>
          <dl className="grid grid-cols-[7rem_1fr] rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden text-sm">
            <dt className="px-3 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">Latitude</dt>
            <dd className="px-3 py-2 font-mono text-slate-900 dark:text-slate-100">
              {location.kind === "ready" ? location.value.latitude.toFixed(6) : "-"}
            </dd>
            <dt className="px-3 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-t border-slate-300 dark:border-slate-700">
              Longitude
            </dt>
            <dd className="px-3 py-2 font-mono text-slate-900 dark:text-slate-100 border-t border-slate-300 dark:border-slate-700">
              {location.kind === "ready" ? location.value.longitude.toFixed(6) : "-"}
            </dd>
            <dt className="px-3 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-t border-slate-300 dark:border-slate-700">
              Akurasi
            </dt>
            <dd className="px-3 py-2 font-mono text-slate-900 dark:text-slate-100 border-t border-slate-300 dark:border-slate-700">
              {location.kind === "ready" ? `±${Math.round(location.value.accuracy)} m` : "-"}
            </dd>
          </dl>
          {lokasi ? <LokasiStatus lokasi={lokasi} kampusJadwal={kampusMengajar(data.jadwal)} /> : null}
          <p role="status" aria-live="polite" className="text-xs text-slate-600 dark:text-slate-400">
            {location.kind === "reading" ? "Membaca lokasi..." : null}
            {location.kind === "error" ? <span className="text-red-700 dark:text-red-400">{location.message}</span> : null}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={readLocation} disabled={location.kind === "reading" || submitting}>
            <LocateFixed className="w-4 h-4" aria-hidden="true" />
            Perbarui Lokasi
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input label="Tanggal" value={formatLongDate(today)} readOnly />
          <Input label="Jam (WIB, waktu server)" value={jakartaTime(now)} readOnly className="font-mono" />
        </div>
        {data.holiday ? (
          <p className="text-xs text-amber-800 dark:text-amber-300">Hari ini {data.holiday}. Absen tetap dicatat.</p>
        ) : null}

        {needKeterangan ? (
          <TextArea id="absen-keterangan" label="Keterangan (wajib di luar zona) *" value={keterangan} onChange={setKeterangan} maxLength={300} />
        ) : null}

        <FormError message={submitError} />

        {done ? (
          <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            Absen datang dan pulang hari ini sudah lengkap.
          </p>
        ) : (
          <Button type="submit" size="lg" className="w-full" disabled={submitting || location.kind === "reading"}>
            <Send className="w-4 h-4" aria-hidden="true" />
            {submitting ? "Mengirim..." : `Kirim Absen ${kind ? KIND_LABELS[kind] : ""}`}
          </Button>
        )}
      </form>

      <section className={`${PUBLIC_CARD_CLASS} space-y-3`} aria-label="Riwayat absen 7 hari">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
          <Clock className="w-4 h-4" aria-hidden="true" />
          Riwayat 7 Hari
        </h2>
        {data.history.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">Belum ada absen dalam 7 hari terakhir.</p>
        ) : (
          <ul role="list" className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.history.map((day) => (
              <li key={day.date} className="py-2.5 space-y-1">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">{formatLongDate(day.date)}</p>
                <EntryLine kind="datang" entry={day.datang} />
                <EntryLine kind="pulang" entry={day.pulang} />
              </li>
            ))}
          </ul>
        )}
        <p className="flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-400">
          <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
          Lokasi hanya dibaca saat form ini dibuka. Foto hanya bisa dilihat admin fakultas.
        </p>
      </section>

      <CameraPhotoModal
        isOpen={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={setPhoto}
        title="Ambil Foto Absensi"
        description="Foto wajah Anda langsung dari kamera sebagai bukti kehadiran."
        facingMode="user"
        fileNamePrefix="foto-absen"
      />
    </PublicPage>
  );
}
