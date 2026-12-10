import { rangesOverlap } from "@/lib/akademik/schedule";
import type { ScheduleRow } from "@/lib/akademik/rows";
import type { DayOfWeek } from "@/types/akademik";
import type { Booking, BookingStatus, Room, RoomCategory } from "@/types/sarpras";

/** Ruang yang dicek bawaan; Aula bisa dinyalakan, Ruang Staf/Dosen tidak pernah ikut. */
export const TEACHING_ROOM_CATEGORIES: RoomCategory[] = ["Ruang Kelas", "Laboratorium"];

/** Peminjaman yang masih berlaku; tidak memblokir ruang, hanya ditampilkan sebagai catatan. */
const NOTABLE_BOOKING_STATUSES: BookingStatus[] = ["Menunggu Persetujuan", "Disetujui", "Sedang Dipinjam"];

export interface TimeWindow {
  /** YYYY-MM-DD (WIB). */
  date: string;
  start: string;
  end: string;
}

export type RoomState = "kosong" | "dipakai" | "perbaikan";

export interface RoomAvailability {
  room: Room;
  state: RoomState;
  /** Sesi kuliah yang beririsan dengan jendela waktu. */
  usedBy: ScheduleRow[];
  /** Sesi kuliah pertama di ruang ini setelah jendela berakhir; null = kosong sampai akhir hari. */
  nextUse: ScheduleRow | null;
  /** Peminjaman berlaku yang beririsan dengan jendela waktu. */
  bookings: Booking[];
}

/** 1 = Senin … 7 = Minggu untuk tanggal kalender YYYY-MM-DD. */
export function dayOfWeekFromDate(date: string): DayOfWeek {
  const sundayFirst = new Date(`${date}T12:00:00Z`).getUTCDay();
  return (sundayFirst === 0 ? 7 : sundayFirst) as DayOfWeek;
}

const hhmm = (time: string) => time.slice(0, 5);

const overlapsWindow = (start: string, end: string, window: TimeWindow) =>
  rangesOverlap(hhmm(start), hhmm(end), window.start, window.end);

/** Sesi kuliah yang memakai ruang tertentu pada hari & jam tersebut. */
export function findRoomScheduleClashes(
  rows: ScheduleRow[],
  roomId: string,
  window: TimeWindow
): ScheduleRow[] {
  const day = dayOfWeekFromDate(window.date);
  return rows.filter(
    (r) =>
      r.schedule.room_id === roomId &&
      r.schedule.day_of_week === day &&
      overlapsWindow(r.schedule.start_time, r.schedule.end_time, window)
  );
}

export function computeRoomAvailability(
  window: TimeWindow,
  rows: ScheduleRow[],
  rooms: Room[],
  bookings: Booking[],
  categories: RoomCategory[]
): RoomAvailability[] {
  const day = dayOfWeekFromDate(window.date);
  const dayRows = rows
    .filter((r) => r.schedule.day_of_week === day && r.schedule.room_id)
    .sort((a, b) => a.schedule.start_time.localeCompare(b.schedule.start_time));
  const dayBookings = bookings.filter(
    (b) =>
      b.room_id &&
      b.booking_date === window.date &&
      NOTABLE_BOOKING_STATUSES.includes(b.status) &&
      overlapsWindow(b.start_time, b.end_time, window)
  );

  return rooms
    .filter((room) => categories.includes(room.category))
    .map((room) => {
      const roomRows = dayRows.filter((r) => r.schedule.room_id === room.id);
      const usedBy = roomRows.filter((r) => overlapsWindow(r.schedule.start_time, r.schedule.end_time, window));
      const state: RoomState =
        room.status === "Perbaikan" ? "perbaikan" : usedBy.length > 0 ? "dipakai" : "kosong";
      return {
        room,
        state,
        usedBy,
        nextUse: roomRows.find((r) => r.schedule.start_time >= window.end) ?? null,
        bookings: dayBookings.filter((b) => b.room_id === room.id),
      };
    })
    .sort((a, b) => a.room.code.localeCompare(b.room.code));
}
