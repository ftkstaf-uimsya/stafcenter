-- Migrasi 016: Penyelarasan Data Master Dosen & Mata Kuliah dengan jadwal SIAKAD
-- Jalankan SETELAH 015_jadwal_kuliah.sql, di SQL Editor Supabase. Script bersifat idempoten.
--
-- PERHATIAN: migrasi ini MENGHAPUS kolom secara permanen. Salinan penuh kedua tabel disimpan
-- lebih dulu di backup_016_lecturers dan backup_016_courses.
--
-- Dosen  : hapus nidn_nip, employment_status, academic_rank, office_room_id, email.
--          Tetap: full_name (kunci unik baru), homebase_prodi, unit_id, phone, is_active, notes.
-- Makul  : satu kolom sks menggantikan sks_theory + sks_practice; hapus code, curriculum_year,
--          course_type, lecturer_id (dosen kini per jadwal), preferred_room_id, description.
--          Kunci unik baru: (prodi, semester, name).

-- ============================================================================
-- 1. CADANGAN SEBELUM PERUBAHAN
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.backup_016_lecturers AS TABLE public.lecturers;
CREATE TABLE IF NOT EXISTS public.backup_016_courses AS TABLE public.courses;
ALTER TABLE public.backup_016_lecturers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backup_016_courses ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 2. PASTIKAN TIDAK ADA DUPLIKAT YANG MENGHALANGI KUNCI UNIK BARU
-- ============================================================================

DO $$
DECLARE
  v_dupes TEXT;
BEGIN
  SELECT string_agg(full_name, '; ') INTO v_dupes
  FROM (
    SELECT full_name FROM public.lecturers GROUP BY full_name HAVING COUNT(*) > 1
  ) d;
  IF v_dupes IS NOT NULL THEN
    RAISE EXCEPTION 'Nama dosen ganda harus dirapikan dulu sebelum migrasi 016: %', v_dupes;
  END IF;

  SELECT string_agg(prodi || ' smt ' || semester || ' ' || name, '; ') INTO v_dupes
  FROM (
    SELECT prodi, semester, name FROM public.courses
    GROUP BY prodi, semester, name HAVING COUNT(*) > 1
  ) d;
  IF v_dupes IS NOT NULL THEN
    RAISE EXCEPTION 'Mata kuliah ganda (prodi + semester + nama) harus dirapikan dulu sebelum migrasi 016: %', v_dupes;
  END IF;
END $$;

-- ============================================================================
-- 3. MATA KULIAH
-- ============================================================================

ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS sks INTEGER;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'courses' AND column_name = 'sks_theory'
  ) THEN
    UPDATE public.courses
    SET sks = COALESCE(sks_theory, 0) + COALESCE(sks_practice, 0)
    WHERE sks IS NULL;
  END IF;
END $$;

UPDATE public.courses SET sks = 2 WHERE sks IS NULL OR sks < 1;

ALTER TABLE public.courses
  ALTER COLUMN sks SET NOT NULL,
  ALTER COLUMN sks SET DEFAULT 2;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.courses'::regclass AND conname = 'chk_courses_sks'
  ) THEN
    ALTER TABLE public.courses ADD CONSTRAINT chk_courses_sks CHECK (sks BETWEEN 1 AND 24);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.courses'::regclass AND conname = 'uq_courses_prodi_semester_name'
  ) THEN
    ALTER TABLE public.courses
      ADD CONSTRAINT uq_courses_prodi_semester_name UNIQUE (prodi, semester, name);
  END IF;
END $$;

ALTER TABLE public.courses
  DROP COLUMN IF EXISTS code,
  DROP COLUMN IF EXISTS sks_theory,
  DROP COLUMN IF EXISTS sks_practice,
  DROP COLUMN IF EXISTS curriculum_year,
  DROP COLUMN IF EXISTS course_type,
  DROP COLUMN IF EXISTS lecturer_id,
  DROP COLUMN IF EXISTS preferred_room_id,
  DROP COLUMN IF EXISTS description;

-- ============================================================================
-- 4. DOSEN
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.lecturers'::regclass AND conname = 'uq_lecturers_full_name'
  ) THEN
    ALTER TABLE public.lecturers ADD CONSTRAINT uq_lecturers_full_name UNIQUE (full_name);
  END IF;
END $$;

ALTER TABLE public.lecturers
  DROP COLUMN IF EXISTS nidn_nip,
  DROP COLUMN IF EXISTS employment_status,
  DROP COLUMN IF EXISTS academic_rank,
  DROP COLUMN IF EXISTS office_room_id,
  DROP COLUMN IF EXISTS email;
