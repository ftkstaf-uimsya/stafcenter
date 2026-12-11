import { addMinutesToTime } from "@/lib/akademik/schedule";

const BOOKING_DURATION_MINUTES = 120;

export function roundDownToFiveMinutes(time: string): string {
  const [hour, minute] = time.split(":");
  return `${hour}:${String(Math.floor(Number(minute) / 5) * 5).padStart(2, "0")}`;
}

/** Dibatasi 23:59 karena reservasi hanya berlaku pada satu tanggal. */
export function defaultBookingEnd(start: string): string {
  return addMinutesToTime(start, BOOKING_DURATION_MINUTES);
}
