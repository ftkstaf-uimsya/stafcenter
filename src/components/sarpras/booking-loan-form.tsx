"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CalendarPlus,
  Camera,
  CheckCircle2,
  ImagePlus,
  Phone,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import { defaultBookingEnd, roundDownToFiveMinutes } from "@/lib/sarpras/booking-time";
import {
  formatClassOptionLabel,
  getCurrentWibTimeHHMM,
  useTodayWibIso,
} from "@/lib/sarpras/sirkulasi-utils";
import { compressPhotoIfNeeded } from "@/lib/media/compress-image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { CameraPhotoModal } from "@/components/ui/camera-photo-modal";
import { RoomScheduleNotice } from "@/components/akademik/room-schedule-notice";

type DeskBookingInitialStatus =
  | "Menunggu Persetujuan"
  | "Disetujui"
  | "Sedang Dipinjam";

interface BookingLoanFormProps {
  mode: "inline" | "modal";
  onSuccess?: () => void;
  onCancel?: () => void;
}

export function BookingLoanForm({
  mode,
  onSuccess,
  onCancel,
}: BookingLoanFormProps) {
  const {
    rooms,
    campusUnits,
    academicClasses,
    addBooking,
    uploadEntityFile,
  } = useSarpras();

  const todayWibIso = useTodayWibIso();

  const activeClasses = useMemo(
    () => academicClasses.filter((c) => c.is_active),
    [academicClasses]
  );

  const [selectedClassId, setSelectedClassId] = useState("");
  const [borrowerName, setBorrowerName] = useState("");
  const [borrowerPhone, setBorrowerPhone] = useState("");
  const [showWhatsappInput, setShowWhatsappInput] = useState(false);
  const [roomId, setRoomId] = useState(() => rooms[0]?.id || "");
  const [activityName, setActivityName] = useState("");
  const [bookingDate, setBookingDate] = useState(todayWibIso);
  const [bookingDateDirty, setBookingDateDirty] = useState(false);
  // Jam diisi saat kelas dipilih; yang sudah diubah staf tidak ditimpa lagi.
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [startTimeDirty, setStartTimeDirty] = useState(false);
  const [endTimeDirty, setEndTimeDirty] = useState(false);
  const [initialStatus, setInitialStatus] =
    useState<DeskBookingInitialStatus>("Menunggu Persetujuan");

  const [conflictError, setConflictError] = useState("");
  const [inlineSuccessMessage, setInlineSuccessMessage] = useState("");

  // Foto Bukti Peminjaman (Opsional)
  const [cameraPhotoModalOpen, setCameraPhotoModalOpen] = useState(false);
  const [bookingPhotoFile, setBookingPhotoFile] = useState<File | null>(null);
  const [bookingPhotoPreview, setBookingPhotoPreview] = useState<string | null>(
    null
  );
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const galleryPhotoInputRef = useRef<HTMLInputElement>(null);

  const selectedClass = useMemo(
    () => academicClasses.find((c) => c.id === selectedClassId) || null,
    [academicClasses, selectedClassId]
  );

  useEffect(() => {
    if (!bookingDateDirty) {
      setBookingDate(todayWibIso);
    }
  }, [bookingDateDirty, todayWibIso]);

  useEffect(() => {
    if (!roomId && rooms.length > 0) {
      setRoomId(rooms[0].id);
    }
  }, [roomId, rooms]);

  useEffect(() => {
    return () => {
      if (bookingPhotoPreview) {
        URL.revokeObjectURL(bookingPhotoPreview);
      }
    };
  }, [bookingPhotoPreview]);

  const handlePickPhoto = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setConflictError(
        "Pilih berkas gambar (JPG, PNG, atau WEBP) untuk foto bukti peminjaman."
      );
      return;
    }
    setConflictError("");
    setBookingPhotoFile(file);
    setBookingPhotoPreview(URL.createObjectURL(file));
  };

  const handleClearPhoto = () => {
    setBookingPhotoFile(null);
    setBookingPhotoPreview(null);
  };

  const applyStartTime = (time: string) => {
    setStartTime(time);
    if (time && !endTimeDirty) setEndTime(defaultBookingEnd(time));
  };

  const handleClassChange = (id: string) => {
    setSelectedClassId(id);
    const cls = academicClasses.find((c) => c.id === id);
    if (!cls) return;
    setBorrowerName(`${cls.dpm_name} (DPM ${cls.class_code})`);
    setBorrowerPhone(cls.dpm_phone && cls.dpm_phone !== "-" ? cls.dpm_phone : "");
    if (cls.default_room_id) {
      setRoomId(cls.default_room_id);
    }
    if (!startTimeDirty) {
      applyStartTime(roundDownToFiveMinutes(getCurrentWibTimeHHMM()));
    }
  };

  const resetFormFields = (keepSuccessNotice = false) => {
    setSelectedClassId("");
    setBorrowerName("");
    setBorrowerPhone("");
    setShowWhatsappInput(false);
    setRoomId(rooms[0]?.id || "");
    setActivityName("");
    setBookingDate(todayWibIso);
    setBookingDateDirty(false);
    setStartTime("");
    setEndTime("");
    setStartTimeDirty(false);
    setEndTimeDirty(false);
    setInitialStatus("Menunggu Persetujuan");
    setConflictError("");
    if (!keepSuccessNotice) {
      setInlineSuccessMessage("");
    }
    setBookingPhotoFile(null);
    setBookingPhotoPreview(null);
  };

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingBooking) return;
    setConflictError("");
    setInlineSuccessMessage("");

    if (!selectedClass) {
      setConflictError(
        "Pilih Kelas Mahasiswa terlebih dahulu dari Data Master Kelas."
      );
      return;
    }
    if (!borrowerName.trim() || !activityName.trim()) {
      setConflictError("Nama Peminjam dan Nama Kegiatan wajib diisi.");
      return;
    }
    if (!roomId) {
      setConflictError("Pilih ruangan kampus yang akan dipinjam.");
      return;
    }

    // Kolom unit & peserta wajib di tabel bookings, jadi diturunkan dari data kelas.
    const classUnit =
      campusUnits.find((u) => u.id === selectedClass.unit_id) ||
      campusUnits.find(
        (u) => u.code.toUpperCase() === selectedClass.prodi.toUpperCase()
      );
    const savedActivity = activityName.trim();
    const savedBorrower = borrowerName.trim();
    const chosenStatus: DeskBookingInitialStatus =
      mode === "inline" ? initialStatus : "Menunggu Persetujuan";

    const res = addBooking(
      {
        borrower_name: savedBorrower,
        borrower_role: "Mahasiswa/Ormawa",
        borrower_unit: classUnit?.name || selectedClass.prodi,
        unit_id: classUnit?.id || null,
        class_id: selectedClass.id,
        class_code: selectedClass.class_code,
        borrower_lecturer_id: null,
        borrower_official_id: null,
        borrower_phone: borrowerPhone.trim() || "-",
        target_type: "Ruangan",
        room_id: roomId,
        asset_id: null,
        activity_name: savedActivity,
        attendees_count: selectedClass.students_count,
        booking_date: bookingDate,
        start_time: startTime,
        end_time: endTime,
      },
      mode === "inline" ? { initialStatus: chosenStatus } : undefined
    );

    if (!res.ok) {
      setConflictError(res.error || "Terjadi bentrok jadwal peminjaman.");
      return;
    }

    const pendingPhoto = bookingPhotoFile;
    if (pendingPhoto && res.id) {
      setSubmittingBooking(true);
      try {
        const compressed = await compressPhotoIfNeeded(pendingPhoto);
        await uploadEntityFile("booking", res.id, compressed);
      } finally {
        setSubmittingBooking(false);
      }
    }

    if (mode === "inline") {
      resetFormFields(true);
      setInlineSuccessMessage(
        `Reservasi "${savedActivity}" (${savedBorrower}) berhasil dicatat dengan status ${chosenStatus}.`
      );
    }

    onSuccess?.();
  };

  // Langkah form diturunkan dari isian, sama seperti form Alat Kantor Staf.
  const showBorrowerStep = Boolean(selectedClass);
  const showScheduleStep =
    showBorrowerStep &&
    borrowerName.trim() !== "" &&
    roomId !== "" &&
    activityName.trim() !== "";

  return (
    <>
      <form onSubmit={handleBookingSubmit} className="space-y-4">
        {conflictError ? (
          <div
            role="alert"
            className="p-3.5 rounded-md bg-red-50 dark:bg-red-950 border-2 border-red-600 text-xs text-red-900 dark:text-red-200 flex items-start gap-2.5"
          >
            <AlertCircle
              className="w-5 h-5 text-red-700 dark:text-red-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <p className="font-bold">Konflik Jadwal / Validasi Gagal</p>
              <p className="mt-0.5">{conflictError}</p>
            </div>
          </div>
        ) : null}

        {mode === "inline" && inlineSuccessMessage ? (
          <div
            role="status"
            className="p-3 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-600 text-xs font-semibold text-emerald-950 dark:text-emerald-200 flex items-center justify-between gap-2"
          >
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{inlineSuccessMessage}</span>
            </span>
            <button
              type="button"
              onClick={() => setInlineSuccessMessage("")}
              aria-label="Tutup pesan berhasil"
              className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        <Select
          label="Pilih Kelas Mahasiswa (Data Master Kelas & DPM) *"
          value={selectedClassId}
          onChange={(e) => handleClassChange(e.target.value)}
          placeholder={
            activeClasses.length === 0
              ? "Belum ada kelas aktif di Master Kelas"
              : "Ketik kode kelas atau pilih dari daftar..."
          }
          options={activeClasses.map((c) => ({
            value: c.id,
            label: formatClassOptionLabel(c),
          }))}
        />

        {showBorrowerStep ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Nama Lengkap Peminjam *"
                placeholder="Terisi otomatis dari DPM kelas"
                value={borrowerName}
                onChange={(e) => setBorrowerName(e.target.value)}
                required
              />
              <Select
                label="Pilih Ruangan Kampus *"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                options={rooms.map((r) => ({
                  value: r.id,
                  label: `${r.code} - ${r.name} (Kap. ${r.capacity})`,
                }))}
              />
            </div>

            <Input
              label="Nama Kegiatan / Acara *"
              placeholder="Contoh: Seminar Kelas / Praktikum Pengganti"
              value={activityName}
              onChange={(e) => setActivityName(e.target.value)}
              autoFocus
              required
            />
          </>
        ) : null}

        {showScheduleStep ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label="Tanggal Penggunaan *"
                type="date"
                value={bookingDate}
                onChange={(e) => {
                  setBookingDateDirty(true);
                  setBookingDate(e.target.value);
                }}
                required
              />
              <Input
                label="Jam Mulai *"
                type="time"
                value={startTime}
                onChange={(e) => {
                  setStartTimeDirty(true);
                  applyStartTime(e.target.value);
                }}
                required
              />
              <Input
                label="Jam Selesai *"
                type="time"
                value={endTime}
                onChange={(e) => {
                  setEndTimeDirty(true);
                  setEndTime(e.target.value);
                }}
                required
              />
            </div>

            <RoomScheduleNotice
              roomId={roomId}
              slot={{ date: bookingDate, start: startTime, end: endTime }}
              excludeClassId={selectedClassId}
            />

            {mode === "inline" ? (
              <Select
                label="Status Awal Loket *"
                value={initialStatus}
                onChange={(e) =>
                  setInitialStatus(e.target.value as DeskBookingInitialStatus)
                }
                options={[
                  {
                    value: "Menunggu Persetujuan",
                    label: "Menunggu Persetujuan (Baku)",
                  },
                  {
                    value: "Disetujui",
                    label: "Langsung Disetujui",
                  },
                  {
                    value: "Sedang Dipinjam",
                    label: "Langsung Sedang Dipinjam (Serah Terima)",
                  },
                ]}
              />
            ) : null}

            {/* Input Foto Bukti Peminjaman / Serah Terima (Opsional) */}
            <div className="p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Foto Bukti Peminjaman (Opsional)
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Dokumentasi ruangan atau kunci yang dipinjam
                    (JPG/PNG/WEBP, otomatis dikompres).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={galleryPhotoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      handlePickPhoto(e.target.files?.[0] || null);
                      e.target.value = "";
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => galleryPhotoInputRef.current?.click()}
                  >
                    <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Pilih Foto</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setCameraPhotoModalOpen(true)}
                  >
                    <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Ambil Foto</span>
                  </Button>
                </div>
              </div>

              {bookingPhotoPreview && bookingPhotoFile ? (
                <div className="flex items-center gap-3 p-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={bookingPhotoPreview}
                    alt="Pratinjau foto peminjaman fasilitas"
                    className="w-16 h-16 rounded object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                  <div className="min-w-0 flex-1 text-xs">
                    <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {bookingPhotoFile.name}
                    </p>
                    <p className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                      {Math.max(1, Math.round(bookingPhotoFile.size / 1024))} KB
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={handleClearPhoto}
                    aria-label="Hapus foto peminjaman"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Hapus</span>
                  </Button>
                </div>
              ) : null}
            </div>

            {/* Kolom WA Tersembunyi (Dibuka saat klik tombol WA) */}
            {showWhatsappInput ? (
              <div className="p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60">
                <Input
                  label="Nomor WhatsApp / Telepon Aktif (Opsional)"
                  placeholder="Contoh: 0813-2211-9001"
                  value={borrowerPhone}
                  onChange={(e) => setBorrowerPhone(e.target.value)}
                />
              </div>
            ) : null}
          </>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          {showScheduleStep ? (
            <Button
              type="button"
              variant="outline"
              aria-expanded={showWhatsappInput}
              aria-label={
                borrowerPhone.trim() && borrowerPhone.trim() !== "-"
                  ? "WA (Nomor WhatsApp sudah terisi)"
                  : "WA (Tampilkan kolom nomor WhatsApp)"
              }
              onClick={() => setShowWhatsappInput((prev) => !prev)}
            >
              <Phone className="w-4 h-4" aria-hidden="true" />
              <span>WA</span>
              {borrowerPhone.trim() && borrowerPhone.trim() !== "-" ? (
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400"
                />
              ) : null}
            </Button>
          ) : null}

          {mode === "modal" && onCancel ? (
            <Button
              type="button"
              variant="outline"
              disabled={submittingBooking}
              onClick={onCancel}
            >
              Batal
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              disabled={submittingBooking}
              onClick={() => resetFormFields(false)}
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Reset Form</span>
            </Button>
          )}
          {showScheduleStep ? (
            <Button type="submit" variant="primary" disabled={submittingBooking}>
              <CalendarPlus className="w-4 h-4" aria-hidden="true" />
              <span>
                {submittingBooking
                  ? "Menyimpan & Mengunggah Foto..."
                  : "Validasi & Simpan Reservasi"}
              </span>
            </Button>
          ) : null}
        </div>
      </form>

      <CameraPhotoModal
        isOpen={cameraPhotoModalOpen}
        onClose={() => setCameraPhotoModalOpen(false)}
        title="Ambil Foto Bukti Peminjaman Fasilitas"
        onCapture={(file) => handlePickPhoto(file)}
      />
    </>
  );
}
