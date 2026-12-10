-- Migrasi 014: Modul Tata Usaha > Persuratan (Surat Keluar ber-QR, Surat Masuk & Disposisi)
-- Jalankan file ini di SQL Editor Supabase. Script bersifat idempoten.
-- Semua tabel hanya diakses lewat route server Next.js (service role); tidak ada policy anon/authenticated.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. NOMOR INDUK PEJABAT & PENAUTAN AKUN PEJABAT (untuk persetujuan TTE)
-- ============================================================================

ALTER TABLE public.campus_officials
  ADD COLUMN IF NOT EXISTS id_label VARCHAR(10),
  ADD COLUMN IF NOT EXISTS id_number VARCHAR(40);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'campus_officials_id_label_check'
  ) THEN
    ALTER TABLE public.campus_officials
      ADD CONSTRAINT campus_officials_id_label_check
      CHECK (id_label IS NULL OR id_label IN ('NIP', 'NIDN', 'NUPTK', 'NIY'));
  END IF;
END $$;

ALTER TABLE public.staff_accounts
  ADD COLUMN IF NOT EXISTS official_id UUID REFERENCES public.campus_officials(id) ON DELETE SET NULL;

-- Satu pejabat hanya boleh ditautkan ke satu akun agar jejak persetujuan TTE tidak ambigu.
CREATE UNIQUE INDEX IF NOT EXISTS uq_staff_accounts_official_id
  ON public.staff_accounts (official_id)
  WHERE official_id IS NOT NULL;

-- ============================================================================
-- 2. PENGATURAN PERSURATAN (satu baris: kop & format nomor default)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.persuratan_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  default_format_nomor VARCHAR(160) NOT NULL DEFAULT '{NO_URUT}/{KODE}/{BULAN_ROMAWI}/{TAHUN}',
  tempat_surat VARCHAR(80) NOT NULL DEFAULT '',
  kop_mode VARCHAR(10) NOT NULL DEFAULT 'gambar' CHECK (kop_mode IN ('gambar', 'teks')),
  kop_image_path TEXT,
  kop_baris_1 VARCHAR(160) NOT NULL DEFAULT '',
  kop_baris_2 VARCHAR(160) NOT NULL DEFAULT '',
  kop_baris_3 VARCHAR(200) NOT NULL DEFAULT '',
  kop_baris_4 VARCHAR(200) NOT NULL DEFAULT '',
  margin_top_mm SMALLINT NOT NULL DEFAULT 15 CHECK (margin_top_mm BETWEEN 5 AND 50),
  margin_right_mm SMALLINT NOT NULL DEFAULT 20 CHECK (margin_right_mm BETWEEN 5 AND 50),
  margin_bottom_mm SMALLINT NOT NULL DEFAULT 20 CHECK (margin_bottom_mm BETWEEN 5 AND 50),
  margin_left_mm SMALLINT NOT NULL DEFAULT 25 CHECK (margin_left_mm BETWEEN 5 AND 50),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.persuratan_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.persuratan_settings ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 3. KLASIFIKASI & TEMPLATE SURAT
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.surat_klasifikasi (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kode VARCHAR(30) NOT NULL UNIQUE,
  nama VARCHAR(160) NOT NULL,
  format_nomor VARCHAR(160) NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.surat_klasifikasi ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.surat_template (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kode VARCHAR(40) NOT NULL UNIQUE,
  nama VARCHAR(160) NOT NULL,
  klasifikasi_id UUID NOT NULL REFERENCES public.surat_klasifikasi(id) ON DELETE RESTRICT,
  target VARCHAR(12) NOT NULL DEFAULT 'umum' CHECK (target IN ('umum', 'mahasiswa', 'dosen')),
  perihal_default VARCHAR(280) NOT NULL DEFAULT '',
  isi_template TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.surat_template ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 4. BATCH SURAT MASSAL (satu nomor induk, sub-nomor per baris Excel)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.surat_batch (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  judul VARCHAR(200) NOT NULL,
  template_id UUID REFERENCES public.surat_template(id) ON DELETE SET NULL,
  klasifikasi_id UUID NOT NULL REFERENCES public.surat_klasifikasi(id) ON DELETE RESTRICT,
  signer_official_id UUID NOT NULL REFERENCES public.campus_officials(id) ON DELETE RESTRICT,
  nomor_induk INTEGER NOT NULL CHECK (nomor_induk > 0),
  tahun SMALLINT NOT NULL,
  tanggal_surat DATE NOT NULL,
  created_by UUID REFERENCES public.staff_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.surat_batch ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 5. DOKUMEN SURAT (keluar & masuk)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.surat_dokumen (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  jenis VARCHAR(10) NOT NULL CHECK (jenis IN ('keluar', 'masuk')),
  source_mode VARCHAR(10) NOT NULL DEFAULT 'in_app' CHECK (source_mode IN ('in_app', 'upload')),
  status VARCHAR(16) NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'menunggu_ttd', 'revisi', 'terbit', 'dicabut', 'arsip')
  ),
  klasifikasi_id UUID REFERENCES public.surat_klasifikasi(id) ON DELETE RESTRICT,
  template_id UUID REFERENCES public.surat_template(id) ON DELETE SET NULL,
  batch_id UUID REFERENCES public.surat_batch(id) ON DELETE RESTRICT,
  nomor_induk INTEGER,
  nomor_sub INTEGER,
  nomor_surat VARCHAR(160) NOT NULL DEFAULT '',
  nomor_agenda VARCHAR(60) NOT NULL DEFAULT '',
  tanggal_surat DATE NOT NULL,
  tanggal_diterima DATE,
  perihal VARCHAR(280) NOT NULL,
  lampiran_text VARCHAR(80) NOT NULL DEFAULT '-',
  pengirim VARCHAR(200) NOT NULL DEFAULT '',
  tujuan VARCHAR(300) NOT NULL DEFAULT '',
  sifat VARCHAR(10) NOT NULL DEFAULT 'Biasa' CHECK (sifat IN ('Biasa', 'Penting', 'Segera')),
  content_body TEXT NOT NULL DEFAULT '',
  merge_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  qr_position JSONB NOT NULL DEFAULT '{"page":1,"x_percent":70,"y_percent":80,"size_mm":28}'::jsonb,
  file_path TEXT,
  file_name VARCHAR(240),
  file_mime VARCHAR(80),
  file_sha256 VARCHAR(64),
  signed_file_path TEXT,
  verification_token VARCHAR(40) NOT NULL UNIQUE,
  document_hash VARCHAR(64) NOT NULL DEFAULT '',
  signer_official_id UUID REFERENCES public.campus_officials(id) ON DELETE RESTRICT,
  signer_name VARCHAR(150),
  signer_position VARCHAR(150),
  signer_id_label VARCHAR(10),
  signer_id_number VARCHAR(40),
  approved_by UUID REFERENCES public.staff_accounts(id) ON DELETE SET NULL,
  signed_at TIMESTAMPTZ,
  catatan_revisi TEXT,
  revoked_reason TEXT,
  revoked_at TIMESTAMPTZ,
  parent_surat_id UUID REFERENCES public.surat_dokumen(id) ON DELETE SET NULL,
  created_by UUID REFERENCES public.staff_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_surat_dokumen_jenis_status
  ON public.surat_dokumen (jenis, status, tanggal_surat DESC);

CREATE INDEX IF NOT EXISTS idx_surat_dokumen_batch
  ON public.surat_dokumen (batch_id, nomor_sub);

CREATE UNIQUE INDEX IF NOT EXISTS uq_surat_dokumen_nomor_surat
  ON public.surat_dokumen (nomor_surat)
  WHERE nomor_surat <> '' AND jenis = 'keluar';

CREATE UNIQUE INDEX IF NOT EXISTS uq_surat_dokumen_nomor_agenda
  ON public.surat_dokumen (nomor_agenda)
  WHERE nomor_agenda <> '';

ALTER TABLE public.surat_dokumen ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 6. DISPOSISI SURAT MASUK
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.surat_disposisi (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  surat_id UUID NOT NULL REFERENCES public.surat_dokumen(id) ON DELETE CASCADE,
  kepada_official_id UUID REFERENCES public.campus_officials(id) ON DELETE SET NULL,
  kepada_unit_id UUID,
  kepada_label VARCHAR(200) NOT NULL,
  instruksi TEXT NOT NULL,
  sifat VARCHAR(10) NOT NULL DEFAULT 'Biasa' CHECK (sifat IN ('Biasa', 'Penting', 'Segera')),
  batas_waktu DATE,
  status VARCHAR(10) NOT NULL DEFAULT 'dikirim' CHECK (
    status IN ('dikirim', 'diterima', 'diproses', 'selesai')
  ),
  catatan_tindak_lanjut TEXT NOT NULL DEFAULT '',
  created_by UUID REFERENCES public.staff_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_surat_disposisi_surat
  ON public.surat_disposisi (surat_id, created_at DESC);

ALTER TABLE public.surat_disposisi ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 7. LOG VERIFIKASI QR (tanpa IP / user agent)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.surat_verifikasi_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  surat_id UUID REFERENCES public.surat_dokumen(id) ON DELETE SET NULL,
  token VARCHAR(40) NOT NULL,
  hasil VARCHAR(20) NOT NULL,
  scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_surat_verifikasi_log_surat
  ON public.surat_verifikasi_log (surat_id, scanned_at DESC);

ALTER TABLE public.surat_verifikasi_log ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 8. COUNTER NOMOR ATOMIK
-- ============================================================================
-- Nomor diambil dengan UPSERT ... RETURNING sehingga baris counter terkunci per panggilan:
-- dua persetujuan bersamaan tidak pernah mendapat nomor sama, dan nomor yang sudah keluar
-- tidak dipakai ulang walau suratnya dihapus.

CREATE TABLE IF NOT EXISTS public.surat_nomor_counter (
  scope VARCHAR(20) NOT NULL,
  tahun SMALLINT NOT NULL,
  last_value INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (scope, tahun)
);

ALTER TABLE public.surat_nomor_counter ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.next_surat_counter(p_scope TEXT, p_tahun INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_value INTEGER;
BEGIN
  IF p_scope NOT IN ('keluar', 'agenda') THEN
    RAISE EXCEPTION 'Scope counter surat tidak dikenal: %', p_scope;
  END IF;

  INSERT INTO public.surat_nomor_counter AS c (scope, tahun, last_value)
  VALUES (p_scope, p_tahun, 1)
  ON CONFLICT (scope, tahun)
  DO UPDATE SET last_value = c.last_value + 1
  RETURNING c.last_value INTO v_value;

  RETURN v_value;
END;
$$;

REVOKE ALL ON FUNCTION public.next_surat_counter(TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.next_surat_counter(TEXT, INTEGER) TO service_role;

-- ============================================================================
-- 9. PENYIMPANAN BERKAS PRIVAT
-- ============================================================================
-- Lampiran surat bersifat rahasia: bucket tidak publik, akses hanya lewat signed URL dari server.

INSERT INTO storage.buckets (id, name, public)
VALUES ('persuratan-files', 'persuratan-files', false)
ON CONFLICT (id) DO UPDATE SET public = false;
