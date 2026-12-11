-- Migrasi 023: Grup Absensi Dosen & Staf (absen mandiri lewat link pribadi, foto, dan zona lokasi kampus)
-- Jalankan SETELAH 016_penyelarasan_dosen_makul.sql dan 020_tugas_akhir_sita.sql, di SQL Editor Supabase.
-- Script bersifat idempoten. Semua tabel hanya diakses lewat route server Next.js (service role).

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. PESERTA: dosen (terhubung ke Data Master) dan staf FTK
-- link_token adalah kode acak di URL /absen/<kode>. Disimpan apa adanya agar admin bisa
-- menyalin ulang link kapan saja; tabel ini tidak punya policy anon/authenticated.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.absensi_peserta (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nipy VARCHAR(30) UNIQUE,
  full_name VARCHAR(150) NOT NULL CHECK (length(trim(full_name)) > 0),
  jabatan VARCHAR(120) NOT NULL DEFAULT '',
  kategori VARCHAR(10) NOT NULL CHECK (kategori IN ('dosen', 'staf')),
  lecturer_id UUID UNIQUE REFERENCES public.lecturers(id) ON DELETE SET NULL,
  phone VARCHAR(40),
  link_token VARCHAR(40) NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text, '-', ''),
  link_rotated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.absensi_peserta ENABLE ROW LEVEL SECURITY;

-- Data awal: semua dosen aktif di Data Master. Staf ditambahkan dari menu Peserta & Link.
INSERT INTO public.absensi_peserta (full_name, jabatan, kategori, lecturer_id, phone)
SELECT l.full_name, 'Dosen FTK', 'dosen', l.id, l.phone
FROM public.lecturers l
WHERE l.is_active
ON CONFLICT (lecturer_id) DO NOTHING;

-- ============================================================================
-- 2. ZONA LOKASI: lingkaran titik tengah + radius per kampus
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.absensi_zona (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nama VARCHAR(80) NOT NULL UNIQUE CHECK (length(trim(nama)) > 0),
  latitude NUMERIC(9, 6) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude NUMERIC(9, 6) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  radius_m INTEGER NOT NULL CHECK (radius_m BETWEEN 30 AND 2000),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.absensi_zona ENABLE ROW LEVEL SECURITY;

-- Titik tengah dari Google Maps kiriman pemilik project; radius = setengah sisi terpanjang area + cadangan GPS.
INSERT INTO public.absensi_zona (nama, latitude, longitude, radius_m) VALUES
  ('Kampus 1', -8.451008, 114.099032, 120),
  ('Kampus 2', -8.440990, 114.112930, 170)
ON CONFLICT (nama) DO NOTHING;

-- ============================================================================
-- 3. CATATAN ABSEN: satu kali datang dan satu kali pulang per peserta per hari
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.absensi_catatan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  peserta_id UUID NOT NULL REFERENCES public.absensi_peserta(id) ON DELETE CASCADE,
  kind VARCHAR(10) NOT NULL CHECK (kind IN ('datang', 'pulang')),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  attendance_date DATE NOT NULL,
  latitude NUMERIC(9, 6) NOT NULL,
  longitude NUMERIC(9, 6) NOT NULL,
  accuracy_m INTEGER NOT NULL CHECK (accuracy_m >= 0),
  zona_id UUID REFERENCES public.absensi_zona(id) ON DELETE SET NULL,
  zona_nama VARCHAR(80),
  distance_m INTEGER NOT NULL CHECK (distance_m >= 0),
  status VARCHAR(10) NOT NULL CHECK (status IN ('sah', 'menunggu', 'disahkan', 'ditolak')),
  keterangan TEXT,
  shared_device BOOLEAN NOT NULL DEFAULT FALSE,
  device_hash VARCHAR(64),
  photo_path TEXT,
  photo_deleted_at TIMESTAMPTZ,
  verified_by VARCHAR(150),
  verified_at TIMESTAMPTZ,
  CONSTRAINT uq_absensi_catatan UNIQUE (peserta_id, attendance_date, kind)
);

CREATE INDEX IF NOT EXISTS idx_absensi_catatan_date ON public.absensi_catatan(attendance_date);
CREATE INDEX IF NOT EXISTS idx_absensi_catatan_status ON public.absensi_catatan(status) WHERE status = 'menunggu';
CREATE INDEX IF NOT EXISTS idx_absensi_catatan_device ON public.absensi_catatan(attendance_date, device_hash);
CREATE INDEX IF NOT EXISTS idx_absensi_catatan_photo ON public.absensi_catatan(recorded_at)
  WHERE photo_path IS NOT NULL AND photo_deleted_at IS NULL;
ALTER TABLE public.absensi_catatan ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 4. ATURAN: satu baris. libur_mingguan memakai nomor hari JavaScript (0 = Minggu, 5 = Jumat).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.absensi_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  staf_batas_datang TIME NOT NULL DEFAULT '07:55',
  staf_batas_pulang TIME NOT NULL DEFAULT '13:30',
  libur_mingguan SMALLINT[] NOT NULL DEFAULT '{5}',
  max_accuracy_m INTEGER NOT NULL DEFAULT 100 CHECK (max_accuracy_m BETWEEN 10 AND 1000),
  foto_retensi_hari INTEGER NOT NULL DEFAULT 60 CHECK (foto_retensi_hari BETWEEN 7 AND 365),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by VARCHAR(150)
);

ALTER TABLE public.absensi_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO public.absensi_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 5. FOTO BUKTI PRIVAT (JPEG, maks. 512 KB; dikompres di HP sebelum dikirim)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('absensi-foto', 'absensi-foto', false, 524288, ARRAY['image/jpeg'])
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;
