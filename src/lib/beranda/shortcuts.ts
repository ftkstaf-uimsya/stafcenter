import {
  CalendarDays,
  ClipboardPlus,
  FolderCheck,
  LayoutDashboard,
  type LucideIcon,
  Signature,
  Warehouse,
} from "lucide-react";
import type { SarprasPageKey } from "@/types/sarpras";

export const MAX_SHORTCUTS = 4;

export type ShortcutId =
  | "pinjam-cepat"
  | "inventaris-ftk-rekap"
  | "jadwal-kuliah"
  | "rekap-perangkat"
  | "persetujuan-tte"
  | "dashboard-sarpras";

export interface Shortcut {
  id: ShortcutId;
  label: string;
  icon: LucideIcon;
  href: string;
  /** Cukup salah satu izin. */
  pageKeys: readonly SarprasPageKey[];
}

type CanAccessPage = (pageKey: SarprasPageKey) => boolean;

/** Halaman yang bisa tampil di Beranda; tampilannya dipetakan di shortcut-panel.tsx. */
export const SHORTCUTS: readonly Shortcut[] = [
  {
    id: "pinjam-cepat",
    label: "Pinjam Cepat",
    icon: ClipboardPlus,
    href: "/sarpras/sirkulasi-invent/pinjam-cepat",
    pageKeys: ["sirkulasi-invent", "peminjaman"],
  },
  {
    id: "inventaris-ftk-rekap",
    label: "Inventaris FTK",
    icon: Warehouse,
    href: "/sarpras/inventaris-ftk",
    pageKeys: ["inventaris-ftk"],
  },
  {
    id: "jadwal-kuliah",
    label: "Jadwal Kuliah",
    icon: CalendarDays,
    href: "/akademik/jadwal-kuliah",
    pageKeys: ["jadwal-kuliah"],
  },
  {
    id: "rekap-perangkat",
    label: "Rekap Perangkat",
    icon: FolderCheck,
    href: "/rekap-perangkat",
    pageKeys: ["rekap-perangkat"],
  },
  {
    id: "persetujuan-tte",
    label: "Persetujuan TTE",
    icon: Signature,
    href: "/tata-usaha/persuratan/persetujuan",
    pageKeys: ["persuratan-ttd"],
  },
  {
    id: "dashboard-sarpras",
    label: "Dashboard Sarpras",
    icon: LayoutDashboard,
    href: "/sarpras/dashboard",
    pageKeys: ["dashboard"],
  },
];

export function availableShortcuts(canAccessPage: CanAccessPage): Shortcut[] {
  return SHORTCUTS.filter((shortcut) => shortcut.pageKeys.some(canAccessPage));
}

/** Mengikuti urutan tersimpan; pintasan yang izinnya sudah dicabut dilewati. */
export function resolveShortcuts(ids: readonly string[], canAccessPage: CanAccessPage): Shortcut[] {
  const available = availableShortcuts(canAccessPage);
  return ids
    .flatMap((id) => available.find((shortcut) => shortcut.id === id) ?? [])
    .slice(0, MAX_SHORTCUTS);
}

type ParseResult = { ok: true; ids: ShortcutId[] } | { ok: false; error: string };

export function parseShortcutIds(raw: unknown, canAccessPage: CanAccessPage): ParseResult {
  if (!Array.isArray(raw)) return { ok: false, error: "Format data tidak valid." };
  if (raw.length > MAX_SHORTCUTS) {
    return { ok: false, error: `Pintasan paling banyak ${MAX_SHORTCUTS}.` };
  }
  if (new Set(raw).size !== raw.length) {
    return { ok: false, error: "Pintasan tidak boleh ganda." };
  }
  const ids = resolveShortcuts(raw, canAccessPage).map((shortcut) => shortcut.id);
  if (ids.length !== raw.length) {
    return { ok: false, error: "Ada pintasan yang tidak dikenal atau tidak diizinkan untuk akun ini." };
  }
  return { ok: true, ids };
}
