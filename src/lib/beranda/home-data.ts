import {
  getCurrentWibTimeHHMM,
  isLoanOverdueDay,
  toWibDateIso,
} from "@/lib/sarpras/sirkulasi-utils";
import type {
  Booking,
  BookingStatus,
  MaintenanceLog,
  MaintenanceStatus,
  OfficeKitLoan,
  OfficeKitLoanStatus,
  SarprasPageKey,
} from "@/types/sarpras";

type CanAccessPage = (pageKey: SarprasPageKey) => boolean;

export function getGreeting(now: Date): string {
  const hour = Number(getCurrentWibTimeHHMM(now).slice(0, 2));
  if (hour >= 4 && hour < 11) return "Selamat pagi";
  if (hour >= 11 && hour < 15) return "Selamat siang";
  if (hour >= 15 && hour < 18) return "Selamat sore";
  return "Selamat malam";
}

/** Pinjaman yang belum kembali melewati jam estimasinya, termasuk sisa hari sebelumnya. */
export function isLoanPastReturnTime(loan: OfficeKitLoan, now: Date): boolean {
  if (loan.status !== "Dipinjam") return false;
  const todayIso = toWibDateIso(now.toISOString()) ?? "";
  if (isLoanOverdueDay(loan, todayIso)) return true;
  return (
    loan.loan_date === todayIso &&
    Boolean(loan.expected_return_time) &&
    loan.expected_return_time.slice(0, 5) < getCurrentWibTimeHHMM(now)
  );
}

/* ---------- Perlu Tindakan ---------- */

export type AttentionKey = "pemeliharaan" | "peminjaman" | "pinjaman" | "pendaftaran";

export interface AttentionItem {
  key: AttentionKey;
  count: number;
  label: string;
  href: string;
}

interface AttentionInput {
  openMaintenance: number;
  pendingBookings: number;
  overdueLoans: number;
  pendingRegistrations: number;
  canAccessPage: CanAccessPage;
}

export function buildAttentionItems(input: AttentionInput): AttentionItem[] {
  const candidates: Array<AttentionItem & { pageKey: SarprasPageKey }> = [
    {
      key: "pemeliharaan",
      pageKey: "pemeliharaan",
      count: input.openMaintenance,
      label: "Tiket pemeliharaan belum selesai",
      href: "/sarpras/pemeliharaan",
    },
    {
      key: "peminjaman",
      pageKey: "peminjaman",
      count: input.pendingBookings,
      label: "Reservasi menunggu persetujuan",
      href: "/sarpras/peminjaman",
    },
    {
      key: "pinjaman",
      pageKey: "sirkulasi-invent",
      count: input.overdueLoans,
      label: "Pinjaman alat kantor lewat jam kembali",
      href: "/sarpras/sirkulasi-invent",
    },
    {
      key: "pendaftaran",
      pageKey: "ta-pendaftaran",
      count: input.pendingRegistrations,
      label: "Pendaftaran Tugas Akhir menunggu diperiksa",
      href: "/tugas-akhir/pendaftaran",
    },
  ];
  return candidates
    .filter((item) => item.count > 0 && input.canAccessPage(item.pageKey))
    .map(({ key, count, label, href }) => ({ key, count, label, href }));
}

/* ---------- Aktivitas ---------- */

interface ActivityBase {
  key: string;
  code: string;
  title: string;
  description: string;
  /** Waktu kejadian terakhir (ISO), dipakai untuk urutan dan pengelompokan tanggal WIB. */
  occurredAt: string;
  href: string;
}

export type ActivityItem =
  | (ActivityBase & { kind: "alat"; status: OfficeKitLoanStatus })
  | (ActivityBase & { kind: "reservasi"; status: BookingStatus })
  | (ActivityBase & { kind: "perbaikan"; status: MaintenanceStatus });

export type ActivityKind = ActivityItem["kind"];

export const ACTIVITY_SOURCES: ReadonlyArray<{
  kind: ActivityKind;
  label: string;
  pageKey: SarprasPageKey;
}> = [
  { kind: "alat", label: "Alat Kantor", pageKey: "sirkulasi-invent" },
  { kind: "reservasi", label: "Reservasi", pageKey: "peminjaman" },
  { kind: "perbaikan", label: "Perbaikan", pageKey: "pemeliharaan" },
];

interface ActivityInput {
  officeKitLoans: OfficeKitLoan[];
  bookings: Booking[];
  maintenanceLogs: MaintenanceLog[];
  canAccessPage: CanAccessPage;
  /** Tanpa limit: seluruh aktivitas (halaman Aktivitas). */
  limit?: number;
}

function toEpoch(iso: string): number {
  const value = Date.parse(iso);
  return Number.isNaN(value) ? 0 : value;
}

export function buildRecentActivity({
  officeKitLoans,
  bookings,
  maintenanceLogs,
  canAccessPage,
  limit,
}: ActivityInput): ActivityItem[] {
  const loanItems: ActivityItem[] = canAccessPage("sirkulasi-invent")
    ? officeKitLoans.map((loan) => ({
        kind: "alat",
        key: `alat-${loan.id}`,
        code: loan.loan_code,
        title: `${loan.class_code}: ${loan.borrower_name}`,
        description: loan.kit_items_label,
        occurredAt: loan.returned_at || loan.created_at,
        href: "/sarpras/sirkulasi-invent",
        status: loan.status,
      }))
    : [];

  const bookingItems: ActivityItem[] = canAccessPage("peminjaman")
    ? bookings.map((booking) => ({
        kind: "reservasi",
        key: `reservasi-${booking.id}`,
        code: booking.booking_code,
        title: booking.activity_name,
        description: `${booking.borrower_name} (${booking.borrower_unit})`,
        occurredAt: booking.created_at,
        href: "/sarpras/peminjaman",
        status: booking.status,
      }))
    : [];

  const maintenanceItems: ActivityItem[] = canAccessPage("pemeliharaan")
    ? maintenanceLogs.map((log) => ({
        kind: "perbaikan",
        key: `perbaikan-${log.id}`,
        code: log.ticket_code,
        title: log.issue_title,
        description: `Dilaporkan ${log.reporter_name}`,
        occurredAt: log.completed_at || log.reported_at,
        href: "/sarpras/pemeliharaan",
        status: log.status,
      }))
    : [];

  return [...loanItems, ...bookingItems, ...maintenanceItems]
    .sort((a, b) => toEpoch(b.occurredAt) - toEpoch(a.occurredAt))
    .slice(0, limit);
}

export interface ActivityGroup {
  dateIso: string;
  items: ActivityItem[];
}

/** Urutan masukan dipertahankan, jadi daftar yang sudah terurut menghasilkan tanggal terbaru lebih dulu. */
export function groupActivityByDate(items: ActivityItem[]): ActivityGroup[] {
  const groups = new Map<string, ActivityItem[]>();
  for (const item of items) {
    const dateIso = toWibDateIso(item.occurredAt) ?? "";
    const existing = groups.get(dateIso);
    if (existing) existing.push(item);
    else groups.set(dateIso, [item]);
  }
  return Array.from(groups, ([dateIso, groupItems]) => ({
    dateIso,
    items: groupItems,
  }));
}

const LONG_DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

export function formatLongDate(dateIso: string): string {
  const parsed = new Date(`${dateIso}T12:00:00+07:00`);
  return Number.isNaN(parsed.getTime())
    ? "Tanggal tidak diketahui"
    : LONG_DATE_FORMATTER.format(parsed);
}
