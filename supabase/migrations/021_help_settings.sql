-- Migrasi 021: Pengaturan kontak Pusat Bantuan (satu baris, dikelola Master Admin)
-- Jalankan file ini di SQL Editor Supabase. Script bersifat idempoten.
-- Tabel hanya diakses lewat route server Next.js (service role); tidak ada policy anon/authenticated.

CREATE TABLE IF NOT EXISTS public.help_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  contact_whatsapp VARCHAR(30) NOT NULL DEFAULT '',
  contact_phone VARCHAR(30) NOT NULL DEFAULT '',
  contact_email VARCHAR(120) NOT NULL DEFAULT '',
  office_hours VARCHAR(120) NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES public.staff_accounts(id) ON DELETE SET NULL
);

ALTER TABLE public.help_settings ENABLE ROW LEVEL SECURITY;

-- Nilai CONTOH, bukan kontak asli: ganti lewat Profil > Pengaturan Kontak Bantuan (Master Admin).
INSERT INTO public.help_settings (id, contact_whatsapp, contact_phone, contact_email, office_hours)
VALUES (1, '0812-0000-0000', '0333-000000', 'admin.ftk@example.ac.id', 'Senin–Jumat 08.00–15.00 WIB')
ON CONFLICT (id) DO NOTHING;
