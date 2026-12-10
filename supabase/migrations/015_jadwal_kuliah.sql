-- Migrasi 015: Modul Akademik > Jadwal Kuliah
-- Jalankan file ini di SQL Editor Supabase. Script bersifat idempoten.
-- Tabel hanya diakses lewat route server Next.js (service role); tidak ada policy anon/authenticated.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. GEDUNG KAMPUS 1 & KAMPUS 2
-- Prefiks kode ruang di SIAKAD ("1 - SM5", "2 - A22") adalah nomor kampus.
-- ============================================================================

INSERT INTO public.buildings (code, name, floors_count, zone, description) VALUES
  ('KAMPUS-1', 'Kampus 1', 1, 'Kampus 1', 'Dibuat otomatis untuk ruang kuliah berprefiks "1 -" dari jadwal SIAKAD.'),
  ('KAMPUS-2', 'Kampus 2', 1, 'Kampus 2', 'Dibuat otomatis untuk ruang kuliah berprefiks "2 -" dan ruang tanpa prefiks dari jadwal SIAKAD.')
ON CONFLICT (code) DO NOTHING;

-- ============================================================================
-- 2. TABEL JADWAL KULIAH (satu baris = satu sesi tatap muka berurutan)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.course_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_period VARCHAR(20) NOT NULL CHECK (academic_period ~ '^[0-9]{4}/[0-9]{4}-(GANJIL|GENAP)$'),
  class_id UUID NOT NULL REFERENCES public.academic_classes(id) ON DELETE RESTRICT,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  -- NULL berarti diampu Tim Prodi (KKN, PPL, Magang, Skripsi).
  -- RESTRICT: dosen/ruang yang masih terjadwal tidak boleh hilang diam-diam dari jadwal.
  lecturer_id UUID REFERENCES public.lecturers(id) ON DELETE RESTRICT,
  room_id UUID REFERENCES public.rooms(id) ON DELETE RESTRICT,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_course_schedules_time CHECK (end_time > start_time),
  -- Kelas semester akhir (kondisional) boleh punya sesi beririsan, jadi yang dicegah hanya baris kembar.
  CONSTRAINT uq_course_schedules_class_slot UNIQUE (academic_period, class_id, course_id, day_of_week, start_time)
);

CREATE INDEX IF NOT EXISTS idx_course_schedules_room
  ON public.course_schedules(academic_period, room_id, day_of_week);
CREATE INDEX IF NOT EXISTS idx_course_schedules_lecturer
  ON public.course_schedules(academic_period, lecturer_id, day_of_week);
CREATE INDEX IF NOT EXISTS idx_course_schedules_course
  ON public.course_schedules(course_id);

ALTER TABLE public.course_schedules ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 3. GANTI JADWAL SATU PERIODE SECARA ATOMIK (dipakai fitur Impor Excel)
-- Semua baris lama periode itu dihapus dan baris baru dimasukkan dalam satu transaksi,
-- sehingga impor yang gagal tidak meninggalkan jadwal setengah jadi.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.replace_course_schedules(p_period TEXT, p_rows JSONB)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  DELETE FROM public.course_schedules WHERE academic_period = p_period;

  INSERT INTO public.course_schedules (
    academic_period, class_id, course_id, lecturer_id, room_id, day_of_week, start_time, end_time
  )
  SELECT p_period, r.class_id, r.course_id, r.lecturer_id, r.room_id, r.day_of_week, r.start_time, r.end_time
  FROM jsonb_to_recordset(p_rows) AS r(
    class_id UUID,
    course_id UUID,
    lecturer_id UUID,
    room_id UUID,
    day_of_week SMALLINT,
    start_time TIME,
    end_time TIME
  );

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_course_schedules(TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_course_schedules(TEXT, JSONB) TO service_role;
