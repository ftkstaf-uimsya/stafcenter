import {
  SarprasEntityType,
  SarprasPageKey,
  StaffRole,
  ThesisStage,
  ThesisTrack,
} from "@/types/sarpras";

export type SarprasPageGroup =
  | "sapras"
  | "tugas_akhir"
  | "tata_usaha"
  | "akademik"
  | "rekap_perangkat"
  | "data_master";

export interface SarprasPageMeta {
  key: SarprasPageKey;
  href: string;
  label: string;
  shortLabel: string;
  group: SarprasPageGroup;
}

export const SARPRAS_PAGES: SarprasPageMeta[] = [
  {
    key: "dashboard",
    href: "/sarpras/dashboard",
    label: "Dashboard Ringkasan",
    shortLabel: "Ringkasan",
    group: "sapras",
  },
  {
    key: "sirkulasi-invent",
    href: "/sarpras/sirkulasi-invent",
    label: "Sirkulasi Invent",
    shortLabel: "Sirkulasi",
    group: "sapras",
  },
  {
    key: "inventaris",
    href: "/sarpras/inventaris",
    label: "Inventaris Aset & Barang",
    shortLabel: "Inventaris",
    group: "sapras",
  },
  {
    key: "inventaris-ftk",
    href: "/sarpras/inventaris-ftk",
    label: "Inventaris FTK",
    shortLabel: "Invent. FTK",
    group: "sapras",
  },
  {
    key: "peminjaman",
    href: "/sarpras/peminjaman",
    label: "Peminjaman & Reservasi",
    shortLabel: "Peminjaman",
    group: "sapras",
  },
  {
    key: "pemeliharaan",
    href: "/sarpras/pemeliharaan",
    label: "Pemeliharaan & Kerusakan",
    shortLabel: "Perbaikan",
    group: "sapras",
  },
  {
    key: "bhp",
    href: "/sarpras/bhp",
    label: "Barang Habis Pakai / ATK",
    shortLabel: "Stok BHP",
    group: "sapras",
  },
  {
    key: "ta-skripsi-proposal",
    href: "/tugas-akhir/skripsi/proposal",
    label: "Skripsi: Proposal",
    shortLabel: "Prop. Skripsi",
    group: "tugas_akhir",
  },
  {
    key: "ta-skripsi-sidang",
    href: "/tugas-akhir/skripsi/sidang",
    label: "Skripsi: Sidang",
    shortLabel: "Sidang Skripsi",
    group: "tugas_akhir",
  },
  {
    key: "ta-artikel-proposal",
    href: "/tugas-akhir/artikel-jurnal/proposal",
    label: "Artikel Jurnal: Proposal",
    shortLabel: "Prop. Artikel",
    group: "tugas_akhir",
  },
  {
    key: "ta-artikel-sidang",
    href: "/tugas-akhir/artikel-jurnal/sidang",
    label: "Artikel Jurnal: Sidang",
    shortLabel: "Sidang Artikel",
    group: "tugas_akhir",
  },
  {
    key: "persuratan-keluar",
    href: "/tata-usaha/persuratan/surat-keluar",
    label: "Persuratan: Surat Keluar",
    shortLabel: "Surat Keluar",
    group: "tata_usaha",
  },
  {
    key: "persuratan-ttd",
    href: "/tata-usaha/persuratan/persetujuan",
    label: "Persuratan: Persetujuan TTE",
    shortLabel: "Persetujuan TTE",
    group: "tata_usaha",
  },
  {
    key: "persuratan-template",
    href: "/tata-usaha/persuratan/template",
    label: "Persuratan: Template & Penomoran",
    shortLabel: "Template Surat",
    group: "tata_usaha",
  },
  {
    key: "jadwal-kuliah",
    href: "/akademik/jadwal-kuliah",
    label: "Akademik: Jadwal Kuliah",
    shortLabel: "Jadwal Kuliah",
    group: "akademik",
  },
  {
    key: "rekap-perangkat",
    href: "/rekap-perangkat",
    label: "Rekap Perangkat Pembelajaran",
    shortLabel: "Rekap Perangkat",
    group: "rekap_perangkat",
  },
  {
    key: "ruangan",
    href: "/sarpras/ruangan",
    label: "Gedung & Ruangan",
    shortLabel: "Ruangan",
    group: "data_master",
  },
  {
    key: "kelas",
    href: "/sarpras/kelas",
    label: "Kelas & DPM",
    shortLabel: "Kelas",
    group: "data_master",
  },
  {
    key: "dosen",
    href: "/sarpras/dosen",
    label: "Dosen",
    shortLabel: "Dosen",
    group: "data_master",
  },
  {
    key: "makul",
    href: "/sarpras/makul",
    label: "Mata Kuliah (Makul)",
    shortLabel: "Makul",
    group: "data_master",
  },
  {
    key: "pengurus",
    href: "/sarpras/pengurus",
    label: "Pengurus Kampus",
    shortLabel: "Pengurus",
    group: "data_master",
  },
  {
    key: "unit",
    href: "/sarpras/unit",
    label: "Unit, Prodi & Ormawa",
    shortLabel: "Unit Kerja",
    group: "data_master",
  },
  {
    key: "vendor",
    href: "/sarpras/vendor",
    label: "Teknisi & Vendor",
    shortLabel: "Vendor",
    group: "data_master",
  },
  {
    key: "referensi",
    href: "/sarpras/referensi",
    label: "Master Referensi",
    shortLabel: "Referensi",
    group: "data_master",
  },
];

export const ALL_MANAGEABLE_PAGES: SarprasPageKey[] = SARPRAS_PAGES.map(
  (p) => p.key
);

export const DEFAULT_STAFF_PAGES: SarprasPageKey[] = SARPRAS_PAGES.filter(
  (p) => p.group === "sapras"
).map((p) => p.key);

export const TUGAS_AKHIR_PAGE_KEYS: SarprasPageKey[] = SARPRAS_PAGES.filter(
  (p) => p.group === "tugas_akhir"
).map((p) => p.key);

export const TATA_USAHA_PAGE_KEYS: SarprasPageKey[] = SARPRAS_PAGES.filter(
  (p) => p.group === "tata_usaha"
).map((p) => p.key);

export const DATA_MASTER_PAGE_KEYS: SarprasPageKey[] = SARPRAS_PAGES.filter(
  (p) => p.group === "data_master"
).map((p) => p.key);

export function getThesisPageKey(
  track: ThesisTrack,
  stage: ThesisStage
): SarprasPageKey {
  if (track === "skripsi") {
    return stage === "proposal" ? "ta-skripsi-proposal" : "ta-skripsi-sidang";
  }
  return stage === "proposal" ? "ta-artikel-proposal" : "ta-artikel-sidang";
}

export function getThesisEntityType(
  track: ThesisTrack,
  stage: ThesisStage
): SarprasEntityType {
  if (track === "skripsi") {
    return stage === "proposal" ? "ta_skripsi_proposal" : "ta_skripsi_sidang";
  }
  return stage === "proposal" ? "ta_artikel_proposal" : "ta_artikel_sidang";
}

export function getThesisHref(track: ThesisTrack, stage: ThesisStage): string {
  return track === "skripsi"
    ? `/tugas-akhir/skripsi/${stage}`
    : `/tugas-akhir/artikel-jurnal/${stage}`;
}

const VALID_PAGE_KEY_SET = new Set<string>(ALL_MANAGEABLE_PAGES);
const PAGE_META_BY_KEY = new Map<SarprasPageKey, SarprasPageMeta>(
  SARPRAS_PAGES.map((p) => [p.key, p])
);

export const PERMISSION_PRESETS: Array<{
  id: string;
  label: string;
  pages: SarprasPageKey[];
}> = [
  {
    id: "default_sapras",
    label: `Default SAPRAS (${DEFAULT_STAFF_PAGES.length})`,
    pages: [...DEFAULT_STAFF_PAGES],
  },
  {
    id: "loket_sirkulasi",
    label: "Loket Sirkulasi (2)",
    pages: ["sirkulasi-invent", "pemeliharaan"],
  },
  {
    id: "staf_tugas_akhir",
    label: "Staf Tugas Akhir (4)",
    pages: [...TUGAS_AKHIR_PAGE_KEYS],
  },
  {
    id: "staf_tata_usaha",
    label: "Staf Tata Usaha (2)",
    pages: ["persuratan-keluar", "persuratan-template"],
  },
  {
    id: "staf_rekap_perangkat",
    label: "Staf Rekap Perangkat (1)",
    pages: ["rekap-perangkat"],
  },
  {
    id: "pimpinan_tte",
    label: "Pimpinan / Penandatangan TTE (1)",
    pages: ["persuratan-ttd"],
  },
  {
    id: "all_pages",
    label: `Pilih Semua (${ALL_MANAGEABLE_PAGES.length})`,
    pages: [...ALL_MANAGEABLE_PAGES],
  },
];

export function normalizeAllowedPages(
  role: StaffRole,
  raw: unknown
): SarprasPageKey[] {
  if (role === "master_admin") {
    return [...ALL_MANAGEABLE_PAGES];
  }
  if (raw === null || raw === undefined) {
    return [...DEFAULT_STAFF_PAGES];
  }
  if (!Array.isArray(raw)) {
    return [...DEFAULT_STAFF_PAGES];
  }
  const picked = new Set<SarprasPageKey>();
  for (const item of raw) {
    if (typeof item === "string" && VALID_PAGE_KEY_SET.has(item)) {
      picked.add(item as SarprasPageKey);
    }
  }
  return ALL_MANAGEABLE_PAGES.filter((k) => picked.has(k));
}

export function getPageMeta(
  pageKey: SarprasPageKey
): SarprasPageMeta | undefined {
  return PAGE_META_BY_KEY.get(pageKey);
}

export function canAccessPage(
  user:
    | { role: StaffRole; allowedPages?: SarprasPageKey[] | null }
    | null
    | undefined,
  pageKey: SarprasPageKey | "akun"
): boolean {
  if (!user) return false;
  if (user.role === "master_admin") return true;
  if (pageKey === "akun") return false;
  const normalized = normalizeAllowedPages(user.role, user.allowedPages);
  return normalized.includes(pageKey);
}

export function getPageKeyFromPathname(
  pathname: string | null | undefined
): SarprasPageKey | "akun" | null {
  if (!pathname) return null;
  if (pathname === "/sarpras/akun" || pathname.startsWith("/sarpras/akun/")) {
    return "akun";
  }
  const matched = SARPRAS_PAGES.find(
    (p) => pathname === p.href || pathname.startsWith(`${p.href}/`)
  );
  return matched ? matched.key : null;
}

export function getFirstAllowedHref(
  user:
    | { role: StaffRole; allowedPages?: SarprasPageKey[] | null }
    | null
    | undefined
): string {
  if (!user) return "/sarpras/dashboard";
  if (user.role === "master_admin") return "/sarpras/dashboard";
  const allowed = normalizeAllowedPages(user.role, user.allowedPages);
  const firstKey = allowed[0];
  if (!firstKey) return "/sarpras/dashboard";
  return PAGE_META_BY_KEY.get(firstKey)?.href || "/sarpras/dashboard";
}

export const ACTION_TO_PAGE_KEY: Record<string, SarprasPageKey> = {
  insert_building: "ruangan",
  update_building: "ruangan",
  delete_building: "ruangan",
  insert_room: "ruangan",
  update_room: "ruangan",
  delete_room: "ruangan",

  insert_asset: "inventaris",
  bulk_insert_assets: "inventaris",
  update_asset: "inventaris",
  delete_asset: "inventaris",
  bulk_delete_assets: "inventaris",

  insert_booking: "peminjaman",
  update_booking_status: "peminjaman",
  delete_booking: "peminjaman",

  insert_maintenance: "pemeliharaan",
  update_maintenance: "pemeliharaan",
  delete_maintenance: "pemeliharaan",

  insert_consumable: "bhp",
  update_consumable: "bhp",
  delete_consumable: "bhp",
  insert_consumable_tx: "bhp",

  insert_lecturer: "dosen",
  update_lecturer: "dosen",
  delete_lecturer: "dosen",

  insert_course: "makul",
  update_course: "makul",
  delete_course: "makul",

  insert_official: "pengurus",
  update_official: "pengurus",
  delete_official: "pengurus",

  insert_campus_unit: "unit",
  update_campus_unit: "unit",
  delete_campus_unit: "unit",

  insert_vendor: "vendor",
  update_vendor: "vendor",
  delete_vendor: "vendor",

  insert_asset_category: "referensi",
  update_asset_category: "referensi",
  delete_asset_category: "referensi",
  insert_funding_source: "referensi",
  update_funding_source: "referensi",
  delete_funding_source: "referensi",
  insert_consumable_category: "referensi",
  update_consumable_category: "referensi",
  delete_consumable_category: "referensi",
  insert_consumable_unit: "referensi",
  update_consumable_unit: "referensi",
  delete_consumable_unit: "referensi",

  insert_academic_class: "kelas",
  update_academic_class: "kelas",
  delete_academic_class: "kelas",

  insert_office_kit_item: "sirkulasi-invent",
  update_office_kit_item: "sirkulasi-invent",
  delete_office_kit_item: "sirkulasi-invent",
  bulk_delete_office_kit_items: "sirkulasi-invent",
  checkout_office_kit_loan: "sirkulasi-invent",
  checkin_office_kit_loan: "sirkulasi-invent",
  reopen_office_kit_loan: "sirkulasi-invent",
  delete_office_kit_loan: "sirkulasi-invent",
  resequence_office_kit_items: "sirkulasi-invent",
};

export const ENTITY_TYPE_TO_PAGE_KEY: Record<
  SarprasEntityType,
  SarprasPageKey
> = {
  booking: "peminjaman",
  maintenance: "pemeliharaan",
  asset: "inventaris",
  room: "ruangan",
  consumable: "bhp",
  lecturer: "dosen",
  course: "makul",
  official: "pengurus",
  unit: "unit",
  vendor: "vendor",
  class: "kelas",
  office_kit: "sirkulasi-invent",
  office_loan: "sirkulasi-invent",
  ta_skripsi_proposal: "ta-skripsi-proposal",
  ta_skripsi_sidang: "ta-skripsi-sidang",
  ta_artikel_proposal: "ta-artikel-proposal",
  ta_artikel_sidang: "ta-artikel-sidang",
};
