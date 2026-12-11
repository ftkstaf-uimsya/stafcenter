import type { Metadata } from "next";
import { PublicRegistrationForm } from "@/components/tugas-akhir/public-registration-form";

export const metadata: Metadata = { title: "Pendaftaran Seminar | FTK UIMSYA" };

export default function DaftarTaPage() {
  return <PublicRegistrationForm />;
}
