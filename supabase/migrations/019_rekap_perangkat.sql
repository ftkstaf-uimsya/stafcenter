-- Migrasi 019: Grup Rekap Perangkat (pengumpulan perangkat pembelajaran dosen per periode)
-- Jalankan SETELAH 015_jadwal_kuliah.sql dan 016_penyelarasan_dosen_makul.sql, di SQL Editor Supabase.
-- Script bersifat idempoten. Tabel hanya diakses lewat route server Next.js (service role).

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. BARIS REKAP: satu pasangan mata kuliah + dosen per periode
-- Dibuat dari jadwal kuliah lewat tombol "Sinkronkan dari Jadwal"; kelas paralel tidak dipecah.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.perangkat_pengampu (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_period VARCHAR(20) NOT NULL CHECK (academic_period ~ '^[0-9]{4}/[0-9]{4}-(GANJIL|GENAP)$'),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  -- NULL berarti diampu Tim Prodi (KKN, PPL, Skripsi), bawaannya tidak wajib mengumpulkan.
  lecturer_id UUID REFERENCES public.lecturers(id) ON DELETE RESTRICT,
  is_required BOOLEAN NOT NULL DEFAULT TRUE,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- NULLS NOT DISTINCT: satu baris Tim Prodi per mata kuliah, bukan baris ganda tiap sinkronisasi.
  CONSTRAINT uq_perangkat_pengampu UNIQUE NULLS NOT DISTINCT (academic_period, course_id, lecturer_id)
);

CREATE INDEX IF NOT EXISTS idx_perangkat_pengampu_period ON public.perangkat_pengampu(academic_period);
ALTER TABLE public.perangkat_pengampu ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 2. DOKUMEN TERKUMPUL: ada baris = terkumpul; berkas opsional (penyerahan cetak tetap bisa dicatat)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.perangkat_dokumen (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pengampu_id UUID NOT NULL REFERENCES public.perangkat_pengampu(id) ON DELETE CASCADE,
  doc_type VARCHAR(10) NOT NULL CHECK (doc_type IN ('rps', 'rtm', 'kontrak', 'uts', 'uas')),
  file_path TEXT,
  file_name VARCHAR(240),
  file_mime VARCHAR(120),
  file_size INTEGER CHECK (file_size IS NULL OR file_size > 0),
  submitted_on DATE NOT NULL DEFAULT ((NOW() AT TIME ZONE 'Asia/Jakarta')::date),
  recorded_by VARCHAR(150),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_perangkat_dokumen UNIQUE (pengampu_id, doc_type)
);

ALTER TABLE public.perangkat_dokumen ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 3. PENYIMPANAN BERKAS PRIVAT (PDF, DOC, DOCX; maks. 4 MB)
-- Batas 4 MB mengikuti batas body request fungsi serverless Vercel (±4,5 MB).
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'perangkat-files',
  'perangkat-files',
  false,
  4194304,
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;
