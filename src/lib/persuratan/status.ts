import type { SuratStatus } from "@/types/persuratan";

export type SuratKeluarAction =
  | "update"
  | "submit"
  | "return"
  | "approve"
  | "revoke"
  | "archive"
  | "create_revision"
  | "delete";

const ALLOWED_FROM: Record<SuratKeluarAction, readonly SuratStatus[]> = {
  update: ["draft", "revisi"],
  submit: ["draft", "revisi"],
  return: ["menunggu_ttd"],
  approve: ["menunggu_ttd"],
  revoke: ["terbit", "arsip"],
  archive: ["terbit", "dicabut"],
  create_revision: ["terbit", "dicabut", "arsip"],
  delete: ["draft", "revisi"],
};

const REJECTION_MESSAGE: Record<SuratKeluarAction, string> = {
  update: "Hanya surat Draft atau Perlu Revisi yang dapat diubah. Surat terbit terkunci.",
  submit: "Hanya surat Draft atau Perlu Revisi yang dapat diajukan untuk TTE.",
  return: "Hanya surat yang sedang Menunggu TTE yang dapat dikembalikan untuk revisi.",
  approve: "Hanya surat yang sedang Menunggu TTE yang dapat disetujui.",
  revoke: "Hanya surat yang sudah terbit yang dapat dicabut.",
  archive: "Hanya surat terbit atau dicabut yang dapat diarsipkan.",
  create_revision: "Revisi baru hanya dapat dibuat dari surat yang sudah terbit atau dicabut.",
  delete: "Surat yang sudah diajukan atau terbit tidak dapat dihapus. Cabut surat bila tidak berlaku.",
};

export function canTransition(from: SuratStatus, action: SuratKeluarAction): boolean {
  return ALLOWED_FROM[action].includes(from);
}

export function getTransitionError(action: SuratKeluarAction): string {
  return REJECTION_MESSAGE[action];
}

export const SURAT_STATUS_LABEL: Record<SuratStatus, string> = {
  draft: "Draft",
  menunggu_ttd: "Menunggu TTE",
  revisi: "Perlu Revisi",
  terbit: "Terbit",
  dicabut: "Dicabut",
  arsip: "Diarsipkan",
};

export const SURAT_STATUS_TONE: Record<
  SuratStatus,
  "success" | "warning" | "danger" | "info" | "neutral"
> = {
  draft: "neutral",
  menunggu_ttd: "warning",
  revisi: "danger",
  terbit: "success",
  dicabut: "danger",
  arsip: "info",
};
