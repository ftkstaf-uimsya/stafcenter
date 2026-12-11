import React from "react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { STATUS_LABELS } from "@/lib/absensi/rekap";
import type { AbsensiStatus } from "@/types/absensi";

const STATUS_TONE: Record<AbsensiStatus, BadgeTone> = {
  sah: "success",
  disahkan: "success",
  menunggu: "warning",
  ditolak: "danger",
};

export function AbsensiStatusBadge({ status }: { status: AbsensiStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_LABELS[status]}</Badge>;
}
