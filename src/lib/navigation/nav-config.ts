import {
  BookOpen,
  Briefcase,
  Boxes,
  CalendarDays,
  Building2,
  Cable,
  CalendarClock,
  CalendarRange,
  ClipboardList,
  ClipboardPlus,
  Database,
  FolderCheck,
  GraduationCap,
  HardHat,
  Inbox,
  Landmark,
  LayoutDashboard,
  LayoutTemplate,
  ListChecks,
  ListTodo,
  MapPinned,
  type LucideIcon,
  Mail,
  Monitor,
  Package,
  PieChart,
  QrCode,
  School,
  Send,
  ShieldCheck,
  Signature,
  Tags,
  UserCheck,
  UserCog,
  Users,
  UsersRound,
  Warehouse,
  Wrench,
} from "lucide-react";
import type { SarprasPageKey } from "@/types/sarpras";

export type NavBadgeTone = "warning" | "danger" | "info";

export interface NavLinkItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  exactMatch?: boolean;
  badgeCount?: number;
  badgeTone?: NavBadgeTone;
}

export interface NavParentItem {
  key: string;
  label: string;
  icon: LucideIcon;
  activePrefix: string;
  badgeCount?: number;
  badgeTone?: NavBadgeTone;
  children: NavLinkItem[];
}

export type NavEntry = NavLinkItem | NavParentItem;

export interface NavGroup {
  key: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  entries: NavEntry[];
}

export interface NavCounts {
  activeOfficeLoans: number;
  pendingBookings: number;
  openMaintenance: number;
  lowStock: number;
  damagedAssets: number;
  rooms: number;
  academicClasses: number;
  lecturers: number;
  courses: number;
  campusOfficials: number;
  campusUnits: number;
  maintenanceVendors: number;
  taPendaftaranMenunggu: number;
}

interface BuildNavInput {
  counts: NavCounts;
  canAccessPage: (pageKey: SarprasPageKey) => boolean;
  isMasterAdmin: boolean;
}

export function isNavParent(entry: NavEntry): entry is NavParentItem {
  return "children" in entry;
}

export function isNavLinkActive(item: NavLinkItem, pathname: string) {
  return item.exactMatch
    ? pathname === item.href
    : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function countNavLinks(group: NavGroup) {
  return group.entries.reduce(
    (total, entry) =>
      total + (isNavParent(entry) ? entry.children.length : 1),
    0
  );
}

export function flattenNavLinks(groups: NavGroup[]): NavLinkItem[] {
  return groups.flatMap((group) =>
    group.entries.flatMap((entry) =>
      isNavParent(entry)
        ? entry.children.map((child) => ({
            ...child,
            label: `${entry.label}: ${child.label}`,
          }))
        : [entry]
    )
  );
}

export function getActiveGroupKey(
  groups: NavGroup[],
  pathname: string
): string | null {
  const active = groups.find((group) =>
    flattenNavLinks([group]).some((item) => isNavLinkActive(item, pathname))
  );
  return active ? active.key : null;
}

/** Badge "info" hanya jumlah data (mis. 40 ruangan), jadi tidak dihitung sebagai hal yang perlu ditindak. */
export function getAlertCount(item: NavLinkItem | NavParentItem): number {
  return item.badgeTone === "warning" || item.badgeTone === "danger"
    ? item.badgeCount ?? 0
    : 0;
}

export function countGroupAlerts(group: NavGroup): number {
  return group.entries.reduce(
    (total, entry) =>
      total +
      getAlertCount(entry) +
      (isNavParent(entry)
        ? entry.children.reduce((sum, child) => sum + getAlertCount(child), 0)
        : 0),
    0
  );
}

const positive = (value: number) => (value > 0 ? value : undefined);

export function buildNavGroups({
  counts,
  canAccessPage,
  isMasterAdmin,
}: BuildNavInput): NavGroup[] {
  const link = (
    pageKey: SarprasPageKey,
    item: NavLinkItem
  ): NavLinkItem[] => (canAccessPage(pageKey) ? [item] : []);

  const sirkulasiEntries: NavEntry[] = canAccessPage("sirkulasi-invent")
    ? [
        {
          key: "sirkulasi-invent",
          label: "Sirkulasi Invent",
          icon: Cable,
          activePrefix: "/sarpras/sirkulasi-invent",
          badgeCount: positive(counts.activeOfficeLoans),
          badgeTone: "warning",
          children: [
            {
              href: "/sarpras/sirkulasi-invent/pinjam-cepat",
              label: "Pinjam Cepat",
              shortLabel: "Pinjam Cepat",
              icon: ClipboardPlus,
            },
            {
              href: "/sarpras/sirkulasi-invent",
              label: "Meja & Katalog",
              shortLabel: "Sirkulasi",
              icon: Cable,
              exactMatch: true,
            },
          ],
        },
      ]
    : [];

  const inventarisFtkEntries: NavEntry[] = canAccessPage("inventaris-ftk")
    ? [
        {
          key: "inventaris-ftk",
          label: "Inventaris FTK",
          icon: Warehouse,
          activePrefix: "/sarpras/inventaris-ftk",
          children: [
            {
              href: "/sarpras/inventaris-ftk",
              label: "Rekapitulasi",
              shortLabel: "Rekap Invent",
              icon: PieChart,
              exactMatch: true,
            },
            {
              href: "/sarpras/inventaris-ftk/ruang-kelas",
              label: "Ruang Kelas",
              shortLabel: "Ruang Kelas",
              icon: School,
            },
            {
              href: "/sarpras/inventaris-ftk/log-kondisi",
              label: "Log Kondisi Kelas",
              shortLabel: "Log Kondisi",
              icon: ClipboardList,
            },
            {
              href: "/sarpras/inventaris-ftk/kantor",
              label: "Kantor FTK",
              shortLabel: "Kantor FTK",
              icon: Briefcase,
            },
          ],
        },
      ]
    : [];

  const sarprasEntries: NavEntry[] = [
    ...link("dashboard", {
      href: "/sarpras/dashboard",
      label: "Dashboard Ringkasan",
      shortLabel: "Ringkasan",
      icon: LayoutDashboard,
    }),
    ...sirkulasiEntries,
    ...link("inventaris", {
      href: "/sarpras/inventaris",
      label: "Inventaris Aset & Barang",
      shortLabel: "Inventaris",
      icon: Package,
      badgeCount: positive(counts.damagedAssets),
      badgeTone: "warning",
    }),
    ...inventarisFtkEntries,
    ...link("peminjaman", {
      href: "/sarpras/peminjaman",
      label: "Peminjaman & Reservasi",
      shortLabel: "Peminjaman",
      icon: CalendarClock,
      badgeCount: positive(counts.pendingBookings),
      badgeTone: "warning",
    }),
    ...link("pemeliharaan", {
      href: "/sarpras/pemeliharaan",
      label: "Pemeliharaan & Kerusakan",
      shortLabel: "Perbaikan",
      icon: Wrench,
      badgeCount: positive(counts.openMaintenance),
      badgeTone: "danger",
    }),
    ...link("bhp", {
      href: "/sarpras/bhp",
      label: "Barang Habis Pakai / ATK",
      shortLabel: "Stok BHP",
      icon: Boxes,
      badgeCount: positive(counts.lowStock),
      badgeTone: "danger",
    }),
  ];

  const tugasAkhirEntries: NavEntry[] = [
    ...link("ta-rekap", {
      href: "/tugas-akhir",
      label: "Rekap",
      shortLabel: "Rekap TA",
      icon: ClipboardList,
      exactMatch: true,
    }),
    ...link("ta-pendaftaran", {
      href: "/tugas-akhir/pendaftaran",
      label: "Pendaftaran",
      shortLabel: "Pendaftaran",
      icon: Inbox,
      badgeCount: positive(counts.taPendaftaranMenunggu),
      badgeTone: "warning",
    }),
  ];

  const persuratanChildren: NavLinkItem[] = [
    ...link("persuratan-keluar", {
      href: "/tata-usaha/persuratan/surat-keluar",
      label: "Surat Keluar",
      shortLabel: "Surat Keluar",
      icon: Send,
    }),
    ...link("persuratan-ttd", {
      href: "/tata-usaha/persuratan/persetujuan",
      label: "Persetujuan TTE",
      shortLabel: "Persetujuan",
      icon: Signature,
    }),
    ...link("persuratan-template", {
      href: "/tata-usaha/persuratan/template",
      label: "Template & Penomoran",
      shortLabel: "Template Surat",
      icon: LayoutTemplate,
    }),
  ];

  const tataUsahaEntries: NavEntry[] =
    persuratanChildren.length > 0
      ? [
          {
            key: "persuratan",
            label: "Persuratan",
            icon: Mail,
            activePrefix: "/tata-usaha/persuratan",
            children: [
              {
                href: "/tata-usaha/persuratan",
                label: "Pusat Kendali & Scan QR",
                shortLabel: "Pusat Surat",
                icon: QrCode,
                exactMatch: true,
              },
              ...persuratanChildren,
            ],
          },
        ]
      : [];

  const akademikEntries: NavEntry[] = [
    ...link("jadwal-kuliah", {
      href: "/akademik/jadwal-kuliah",
      label: "Jadwal Kuliah",
      shortLabel: "Jadwal",
      icon: CalendarDays,
    }),
  ];

  const rekapPerangkatEntries: NavEntry[] = canAccessPage("rekap-perangkat")
    ? [
        {
          href: "/rekap-perangkat",
          label: "Ringkasan",
          shortLabel: "Perangkat",
          icon: PieChart,
          exactMatch: true,
        },
        {
          href: "/rekap-perangkat/checklist",
          label: "Checklist Dokumen",
          shortLabel: "Checklist",
          icon: ListChecks,
        },
        {
          href: "/rekap-perangkat/dosen",
          label: "Per Dosen",
          shortLabel: "Per Dosen",
          icon: GraduationCap,
        },
      ]
    : [];

  const absensiEntries: NavEntry[] = canAccessPage("absensi")
    ? [
        {
          href: "/absensi",
          label: "Ringkasan",
          shortLabel: "Absensi",
          icon: PieChart,
          exactMatch: true,
        },
        {
          href: "/absensi/harian",
          label: "Log Harian",
          shortLabel: "Log Harian",
          icon: ClipboardList,
        },
        {
          href: "/absensi/verifikasi",
          label: "Verifikasi Luar Zona",
          shortLabel: "Verifikasi",
          icon: ListTodo,
        },
        {
          href: "/absensi/rekap",
          label: "Rekap Bulanan",
          shortLabel: "Rekap Absen",
          icon: CalendarRange,
        },
        {
          href: "/absensi/peserta",
          label: "Peserta & Link",
          shortLabel: "Peserta",
          icon: UsersRound,
        },
        ...(isMasterAdmin
          ? [
              {
                href: "/absensi/pengaturan",
                label: "Zona & Aturan",
                shortLabel: "Zona",
                icon: MapPinned,
              },
            ]
          : []),
      ]
    : [];

  const dataMasterEntries: NavEntry[] = [
    ...link("ruangan", {
      href: "/sarpras/ruangan",
      label: "Gedung & Ruangan",
      shortLabel: "Ruangan",
      icon: Building2,
      badgeCount: counts.rooms,
      badgeTone: "info",
    }),
    ...link("kelas", {
      href: "/sarpras/kelas",
      label: "Kelas & DPM",
      shortLabel: "Kelas",
      icon: School,
      badgeCount: positive(counts.academicClasses),
      badgeTone: "info",
    }),
    ...link("dosen", {
      href: "/sarpras/dosen",
      label: "Dosen",
      shortLabel: "Dosen",
      icon: GraduationCap,
      badgeCount: positive(counts.lecturers),
      badgeTone: "info",
    }),
    ...link("makul", {
      href: "/sarpras/makul",
      label: "Mata Kuliah (Makul)",
      shortLabel: "Makul",
      icon: BookOpen,
      badgeCount: positive(counts.courses),
      badgeTone: "info",
    }),
    ...link("pengurus", {
      href: "/sarpras/pengurus",
      label: "Pengurus Kampus",
      shortLabel: "Pengurus",
      icon: UserCog,
      badgeCount: positive(counts.campusOfficials),
      badgeTone: "info",
    }),
    ...link("unit", {
      href: "/sarpras/unit",
      label: "Unit, Prodi & Ormawa",
      shortLabel: "Unit Kerja",
      icon: Landmark,
      badgeCount: positive(counts.campusUnits),
      badgeTone: "info",
    }),
    ...link("vendor", {
      href: "/sarpras/vendor",
      label: "Teknisi & Vendor",
      shortLabel: "Vendor",
      icon: HardHat,
      badgeCount: positive(counts.maintenanceVendors),
      badgeTone: "info",
    }),
    ...link("referensi", {
      href: "/sarpras/referensi",
      label: "Master Referensi",
      shortLabel: "Referensi",
      icon: Tags,
    }),
  ];

  const groups: NavGroup[] = [
    {
      key: "ruang-kerja",
      label: "Ruang Kerja Staf",
      shortLabel: "Ruang Kerja",
      icon: Monitor,
      entries: [
        {
          href: "/sarpras/meja-kerja",
          label: "Meja Kerja Pixel",
          shortLabel: "Meja Kerja",
          icon: Monitor,
        },
      ],
    },
    {
      key: "sarpras",
      label: "Operasional Sarpras",
      shortLabel: "Sarpras",
      icon: Building2,
      entries: sarprasEntries,
    },
    {
      key: "akademik",
      label: "Akademik",
      shortLabel: "Akademik",
      icon: CalendarDays,
      entries: akademikEntries,
    },
    {
      key: "rekap-perangkat",
      label: "Rekap Perangkat",
      shortLabel: "Perangkat",
      icon: FolderCheck,
      entries: rekapPerangkatEntries,
    },
    {
      key: "absensi",
      label: "Absensi Dosen & Staf",
      shortLabel: "Absensi",
      icon: UserCheck,
      entries: absensiEntries,
    },
    {
      key: "tugas-akhir",
      label: "Tugas Akhir",
      shortLabel: "Tugas Akhir",
      icon: GraduationCap,
      entries: tugasAkhirEntries,
    },
    {
      key: "tata-usaha",
      label: "Tata Usaha",
      shortLabel: "Tata Usaha",
      icon: Mail,
      entries: tataUsahaEntries,
    },
    {
      key: "data-master",
      label: "Data Master",
      shortLabel: "Data Master",
      icon: Database,
      entries: dataMasterEntries,
    },
    {
      key: "master-admin",
      label: "Master Admin",
      shortLabel: "Master Admin",
      icon: ShieldCheck,
      entries: isMasterAdmin
        ? [
            {
              href: "/sarpras/akun",
              label: "Kelola Akun Staf",
              shortLabel: "Akun Staf",
              icon: Users,
            },
          ]
        : [],
    },
  ];

  return groups.filter((group) => group.entries.length > 0);
}
