import { DAY_LABELS } from "@/lib/akademik/schedule";
import type { ScheduleRow } from "@/lib/akademik/rows";

/** Huruf kecil tanpa spasi/tanda baca, agar "mpi1a" cocok dengan "MPI-1A" dan "1sm5" dengan "1-SM5". */
export function compactSearchText(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

export function parseSearchTerms(query: string): string[] {
  return query.split(/\s+/).map(compactSearchText).filter(Boolean);
}

/** Setiap bidang dipadatkan terpisah supaya satu kata tidak cocok di sambungan dua bidang. */
export function buildScheduleSearchText(row: Omit<ScheduleRow, "searchText">): string {
  return [
    row.courseLabel,
    row.lecturerLabel,
    row.classLabel,
    row.academicClass?.class_code ?? "",
    row.room?.code ?? "",
    row.room?.name ?? "",
    DAY_LABELS[row.schedule.day_of_week],
  ]
    .map(compactSearchText)
    .join("|");
}

/** Semua kata harus ditemukan (DAN), di bidang mana pun. */
export function matchesSearch(searchText: string, terms: string[]): boolean {
  return terms.every((term) => searchText.includes(term));
}
