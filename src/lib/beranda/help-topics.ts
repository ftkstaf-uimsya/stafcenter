import type { SarprasPageKey } from "@/types/sarpras";

export interface HelpTopic {
  question: string;
  answer: string;
  /** Tanpa pageKey: tampil untuk semua staf. */
  pageKey?: SarprasPageKey;
}

export const HELP_TOPICS: readonly HelpTopic[] = [
  {
    question: "Menu yang saya butuhkan tidak muncul, kenapa?",
    answer:
      "Menu mengikuti izin akun Anda. Minta Master Admin menambahkan izin halaman tersebut lewat Kelola Akun Staf.",
  },
  {
    question: "Bagaimana mencari ruang, kelas, atau barang dengan cepat?",
    answer:
      "Tekan Cari di Beranda atau ikon kaca pembesar di bagian atas, lalu ketik nama atau kodenya. Di komputer bisa juga dengan Ctrl + K.",
  },
  {
    question: "Bagaimana meminjamkan alat kantor ke kelas?",
    answer:
      "Buka Pinjam Cepat, lalu isi berurutan: kelas, nama perwakilan, ruang dan barang, terakhir foto dan simpan. Estimasi jam kembali dipilih saat menyerahkan alat.",
    pageKey: "sirkulasi-invent",
  },
  {
    question: "Bagaimana menyetujui reservasi ruangan atau alat?",
    answer:
      "Buka Peminjaman & Reservasi, pilih reservasi yang berstatus Menunggu Persetujuan, lalu ubah statusnya.",
    pageKey: "peminjaman",
  },
  {
    question: "Bagaimana melaporkan kerusakan?",
    answer:
      "Buka Pemeliharaan & Kerusakan, buat laporan baru, pilih barang atau ruangnya, lalu jelaskan kendalanya. Foto bisa dilampirkan.",
    pageKey: "pemeliharaan",
  },
  {
    question: "Bagaimana melihat detail barang dari stikernya?",
    answer:
      "Tekan Scan QR di Beranda dan arahkan kamera ke stiker QR barang. Bila kamera bermasalah, gunakan tombol Scan Gambar.",
    pageKey: "inventaris",
  },
  {
    question: "Bagaimana memperbarui Inventaris FTK dari Excel?",
    answer:
      "Ekspor berkasnya, sunting di Excel, lalu impor kembali. Tekan Periksa Berkas untuk melihat perubahan sebelum data disimpan. Data yang tidak ada di berkas tidak dihapus.",
    pageKey: "inventaris-ftk",
  },
  {
    question: "Bagaimana mencari ruang kelas yang kosong?",
    answer:
      "Buka Jadwal Kuliah lalu pilih tab Ruang Kosong. Ketersediaan dihitung dari jadwal kuliah.",
    pageKey: "jadwal-kuliah",
  },
  {
    question: "Bagaimana mencatat perangkat dosen yang sudah terkumpul?",
    answer:
      "Buka Checklist Dokumen di Rekap Perangkat dan tekan kotak dokumennya. Tekan kotak hijau bila ingin mengunggah berkas atau membatalkan.",
    pageKey: "rekap-perangkat",
  },
  {
    question: "Di mana memeriksa pendaftaran seminar mahasiswa?",
    answer:
      "Buka Pendaftaran di grup Tugas Akhir. Angka pada menu menunjukkan jumlah pendaftaran yang menunggu diperiksa.",
    pageKey: "ta-pendaftaran",
  },
];
