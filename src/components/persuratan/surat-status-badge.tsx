import { Badge } from "@/components/ui/badge";
import { SURAT_STATUS_LABEL, SURAT_STATUS_TONE } from "@/lib/persuratan/status";
import type { SuratStatus } from "@/types/persuratan";

export function SuratStatusBadge({ status }: { status: SuratStatus }) {
  return <Badge tone={SURAT_STATUS_TONE[status]}>{SURAT_STATUS_LABEL[status]}</Badge>;
}
