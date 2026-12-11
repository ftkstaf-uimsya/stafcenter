import React from "react";
import { Edit3 } from "lucide-react";
import { JENIS_TA_LABELS } from "@/lib/tugas-akhir/requirements";
import { PRODI_LABELS } from "@/lib/supabase/seed-data";
import { DetailList, StatusList } from "@/components/tugas-akhir/shared";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import type { TaMahasiswa } from "@/types/tugas-akhir";

interface MahasiswaDrawerProps {
  mahasiswa: TaMahasiswa;
  onEdit: () => void;
  onClose: () => void;
}

export function MahasiswaDrawer({ mahasiswa, onEdit, onClose }: MahasiswaDrawerProps) {
  return (
    <Drawer
      isOpen
      onClose={onClose}
      title={mahasiswa.nama}
      subtitle={`NIM ${mahasiswa.nim}`}
      footer={
        <div className="flex justify-end">
          <Button type="button" size="sm" onClick={onEdit}>
            <Edit3 className="w-4 h-4" aria-hidden="true" />
            Edit Data
          </Button>
        </div>
      }
    >
      <DetailList
        items={[
          { label: "NIM", value: mahasiswa.nim, mono: true },
          { label: "NIS", value: mahasiswa.nis, mono: true },
          { label: "Tahun Masuk", value: mahasiswa.tahun_masuk },
          { label: "Program Studi", value: mahasiswa.prodi ? PRODI_LABELS[mahasiswa.prodi] : null },
          { label: "Jenis TA", value: mahasiswa.jenis_ta ? JENIS_TA_LABELS[mahasiswa.jenis_ta] : null },
          { label: "Judul", value: mahasiswa.judul },
          { label: "Komentar", value: mahasiswa.komentar },
        ]}
      />
      <StatusList mahasiswa={mahasiswa} />
    </Drawer>
  );
}
