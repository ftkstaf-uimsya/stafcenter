-- Migrasi 020: Tugas Akhir model SITA (rekap mahasiswa, pendaftaran ujian, cek status mahasiswa)
-- Jalankan SETELAH 010_staff_page_permissions.sql, di SQL Editor Supabase. Script bersifat idempoten.
-- Tabel hanya diakses lewat route server Next.js (service role), jadi RLS aktif tanpa policy.
--
-- PERINGATAN: bagian 6 MENGHAPUS PERMANEN tabel lama thesis_workflows.
-- Ekspor cadangannya dulu (Table Editor > thesis_workflows > Export > CSV) sebelum menjalankan berkas ini.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. MAHASISWA TUGAS AKHIR
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ta_mahasiswa (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nim TEXT NOT NULL UNIQUE,
  nis TEXT NOT NULL,
  nama TEXT NOT NULL CHECK (length(trim(nama)) > 0),
  tahun_masuk SMALLINT,
  prodi TEXT CHECK (prodi IN ('MPI', 'PBA', 'TBIG', 'TBIN', 'TMTK', 'TIPA', 'PAI')),
  jenis_ta TEXT CHECK (jenis_ta IN ('skripsi', 'artikel', 'buku')),
  judul TEXT,
  ujian_seminar BOOLEAN NOT NULL DEFAULT FALSE,
  revisi_seminar BOOLEAN NOT NULL DEFAULT FALSE,
  ujian_ta BOOLEAN NOT NULL DEFAULT FALSE,
  revisi_ta BOOLEAN NOT NULL DEFAULT FALSE,
  validasi_ijazah BOOLEAN NOT NULL DEFAULT FALSE,
  komentar TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ta_mahasiswa_prodi ON public.ta_mahasiswa(prodi);
ALTER TABLE public.ta_mahasiswa ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 2. PENDAFTARAN UJIAN (dikirim mahasiswa lewat /daftar-ta)
-- berkas: peta kunci_syarat -> {path, name, mime, size}
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ta_pendaftaran (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mahasiswa_id UUID NOT NULL REFERENCES public.ta_mahasiswa(id) ON DELETE CASCADE,
  jenis_ujian TEXT NOT NULL CHECK (jenis_ujian IN ('seminar_proposal', 'ujian_komprehensif', 'seminar_buku')),
  status TEXT NOT NULL DEFAULT 'menunggu' CHECK (status IN ('menunggu', 'lengkap', 'perbaikan')),
  berkas JSONB NOT NULL,
  catatan TEXT,
  diperiksa_oleh TEXT,
  diperiksa_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ta_pendaftaran_status ON public.ta_pendaftaran(status, created_at);
CREATE INDEX IF NOT EXISTS idx_ta_pendaftaran_mahasiswa ON public.ta_pendaftaran(mahasiswa_id);
ALTER TABLE public.ta_pendaftaran ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 3. PEMBATAS LAJU HALAMAN PUBLIK
-- Di database karena memori fungsi serverless Vercel tidak dibagi antar-instans.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ta_rate_limit (
  key TEXT NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  hits INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
);
ALTER TABLE public.ta_rate_limit ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.ta_hit_rate_limit(
  p_key TEXT,
  p_limit INTEGER,
  p_window_seconds INTEGER
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_window TIMESTAMPTZ := to_timestamp(
    floor(extract(epoch FROM NOW()) / p_window_seconds) * p_window_seconds
  );
  v_hits INTEGER;
BEGIN
  INSERT INTO public.ta_rate_limit AS r (key, window_start, hits)
  VALUES (p_key, v_window, 1)
  ON CONFLICT (key, window_start) DO UPDATE SET hits = r.hits + 1
  RETURNING r.hits INTO v_hits;

  DELETE FROM public.ta_rate_limit WHERE window_start < NOW() - INTERVAL '1 day';

  RETURN v_hits <= p_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.ta_hit_rate_limit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ta_hit_rate_limit(TEXT, INTEGER, INTEGER) TO service_role;

-- Membatalkan satu hitungan, dipakai saat login mahasiswa berhasil agar hanya login gagal yang terhitung.
CREATE OR REPLACE FUNCTION public.ta_release_rate_limit(
  p_key TEXT,
  p_window_seconds INTEGER
)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.ta_rate_limit
  SET hits = GREATEST(hits - 1, 0)
  WHERE key = p_key
    AND window_start = to_timestamp(floor(extract(epoch FROM NOW()) / p_window_seconds) * p_window_seconds);
$$;

REVOKE ALL ON FUNCTION public.ta_release_rate_limit(TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ta_release_rate_limit(TEXT, INTEGER) TO service_role;

-- ============================================================================
-- 4. PENYIMPANAN BERKAS PRIVAT (JPG, maks. 10 MB)
-- Diunggah langsung dari browser lewat signed upload URL, jadi tidak terkena batas body Vercel.
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('ta-berkas', 'ta-berkas', false, 10485760, ARRAY['image/jpeg'])
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ============================================================================
-- 5. PINDAHKAN IZIN AKUN STAF: 4 halaman Tugas Akhir lama -> ta-rekap + ta-pendaftaran
-- ============================================================================

UPDATE public.staff_accounts
SET
  allowed_pages = (
    allowed_pages
      - 'ta-skripsi-proposal' - 'ta-skripsi-sidang' - 'ta-artikel-proposal' - 'ta-artikel-sidang'
      - 'ta-rekap' - 'ta-pendaftaran'
  ) || '["ta-rekap", "ta-pendaftaran"]'::jsonb,
  updated_at = NOW()
WHERE jsonb_typeof(allowed_pages) = 'array'
  AND allowed_pages ?| ARRAY['ta-skripsi-proposal', 'ta-skripsi-sidang', 'ta-artikel-proposal', 'ta-artikel-sidang'];

-- ============================================================================
-- 6. HAPUS TABEL LAMA (lihat PERINGATAN di atas: ekspor cadangan dulu)
-- ============================================================================

DROP TABLE IF EXISTS public.thesis_workflows;
