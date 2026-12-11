export type PerangkatDocType = "rps" | "rtm" | "kontrak" | "uts" | "uas";

/** Dokumen yang sudah tercatat terkumpul. Path penyimpanan tidak pernah dikirim ke klien. */
export interface PerangkatDokumen {
  id: string;
  doc_type: PerangkatDocType;
  file_name: string | null;
  file_mime: string | null;
  file_size: number | null;
  submitted_on: string;
  recorded_by: string | null;
}

/** Satu baris rekap = satu pasangan mata kuliah + dosen pada satu periode. */
export interface PerangkatRow {
  id: string;
  course_id: string;
  course_name: string;
  prodi: string;
  semester: number;
  sks: number;
  /** null = Tim Prodi. */
  lecturer_id: string | null;
  lecturer_name: string | null;
  lecturer_phone: string | null;
  is_required: boolean;
  note: string | null;
  /** false bila pasangan ini sudah tidak ada di jadwal periode tersebut. */
  in_schedule: boolean;
  documents: Partial<Record<PerangkatDocType, PerangkatDokumen>>;
}

export interface RekapPerangkatData {
  periods: string[];
  activePeriod: string;
  rows: PerangkatRow[];
  /** Pasangan mata kuliah + dosen di jadwal yang belum masuk rekap. */
  pendingSync: number;
}

export interface PerangkatImportIssue {
  rowNumber: number;
  message: string;
}

export interface PerangkatImportSummary {
  period: string;
  sheetName: string;
  totalRows: number;
  matchedRows: number;
  /** Centang baru yang akan dicatat. */
  newMarks: number;
  /** Centang yang sudah tercatat di aplikasi (dilewati). */
  existingMarks: number;
  unmatched: PerangkatImportIssue[];
  warnings: PerangkatImportIssue[];
}
