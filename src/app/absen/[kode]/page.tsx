import type { Metadata } from "next";
import { AbsenForm } from "@/components/absen/absen-form";

export const metadata: Metadata = {
  title: "Daftar Hadir Harian | FTK UIMSYA",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function AbsenPage({ params }: { params: Promise<{ kode: string }> }) {
  const { kode } = await params;
  return <AbsenForm kode={kode} />;
}
