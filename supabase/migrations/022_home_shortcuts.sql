-- Migrasi 022: Pintasan Beranda per akun staf (maks. 4, urutan array = urutan tab)
-- Jalankan file ini di SQL Editor Supabase. Script bersifat idempoten.
-- Isi divalidasi di route server /api/beranda/shortcuts; akun baru mulai tanpa pintasan.

ALTER TABLE public.staff_workspace_preferences
  ADD COLUMN IF NOT EXISTS home_shortcuts TEXT[] NOT NULL DEFAULT '{}';
