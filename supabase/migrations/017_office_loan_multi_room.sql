-- Migrasi 017: Pinjam Cepat Alat Kantor Staf dapat mencatat lebih dari satu ruang perkuliahan.
-- room_id tetap diisi ruang pertama agar laporan & tampilan lama tetap bekerja.

ALTER TABLE public.office_kit_loans
  ADD COLUMN IF NOT EXISTS room_ids JSONB NOT NULL DEFAULT '[]'::jsonb;

UPDATE public.office_kit_loans
SET room_ids = jsonb_build_array(room_id)
WHERE room_id IS NOT NULL
  AND room_ids = '[]'::jsonb;
