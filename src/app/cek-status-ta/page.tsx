import type { Metadata } from "next";
import { StudentStatusView } from "@/components/tugas-akhir/student-status-view";

export const metadata: Metadata = {
  title: "Cek Status Tugas Akhir | FTK UIMSYA",
  robots: { index: false, follow: false },
};

export default function CekStatusTaPage() {
  return <StudentStatusView />;
}
