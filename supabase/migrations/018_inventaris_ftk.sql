-- Migrasi 018: Menu Inventaris FTK (sumber: berkas "Inventaris FTK.xlsx").
-- Data berupa jumlah agregat per ruang/jenis barang, bukan aset per unit, sehingga
-- disimpan terpisah dari tabel assets. Script idempoten.
-- Tabel hanya diakses lewat route server Next.js (service role); tidak ada policy anon/authenticated.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Jumlah barang per ruang kelas/lab (sheet "Ruang Kelas")
CREATE TABLE IF NOT EXISTS public.room_inventory_counts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  item_name VARCHAR(120) NOT NULL CHECK (length(trim(item_name)) > 0),
  unit VARCHAR(20) NOT NULL DEFAULT 'Unit',
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_room_inventory_counts UNIQUE (room_id, item_name)
);
CREATE INDEX IF NOT EXISTS idx_room_inventory_counts_room ON public.room_inventory_counts(room_id);
ALTER TABLE public.room_inventory_counts ENABLE ROW LEVEL SECURITY;

-- 2. Catatan kondisi singkat per ruang (baris catatan di bawah matriks "Ruang Kelas")
CREATE TABLE IF NOT EXISTS public.room_inventory_notes (
  room_id UUID PRIMARY KEY REFERENCES public.rooms(id) ON DELETE CASCADE,
  note TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.room_inventory_notes ENABLE ROW LEVEL SECURITY;

-- 3. Log temuan kondisi barang di ruang kelas (sheet "Log Kondisi Kelas")
CREATE TABLE IF NOT EXISTS public.room_condition_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  item_name VARCHAR(120) NOT NULL CHECK (length(trim(item_name)) > 0),
  good_qty INTEGER NOT NULL DEFAULT 0 CHECK (good_qty >= 0),
  minor_damage_qty INTEGER NOT NULL DEFAULT 0 CHECK (minor_damage_qty >= 0),
  major_damage_qty INTEGER NOT NULL DEFAULT 0 CHECK (major_damage_qty >= 0),
  description TEXT,
  follow_up VARCHAR(60),
  checked_on DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_room_condition_logs UNIQUE (room_id, item_name, checked_on)
);
CREATE INDEX IF NOT EXISTS idx_room_condition_logs_checked ON public.room_condition_logs(checked_on DESC);
ALTER TABLE public.room_condition_logs ENABLE ROW LEVEL SECURITY;

-- 4. Perlengkapan & peralatan kantor FTK (sheet "Kantor FTK")
CREATE TABLE IF NOT EXISTS public.office_inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_code VARCHAR(30) NOT NULL UNIQUE,
  category VARCHAR(80) NOT NULL DEFAULT 'Lainnya',
  name VARCHAR(150) NOT NULL CHECK (length(trim(name)) > 0),
  spec VARCHAR(150),
  location VARCHAR(120),
  unit VARCHAR(20) NOT NULL DEFAULT 'Unit',
  good_qty INTEGER NOT NULL DEFAULT 0 CHECK (good_qty >= 0),
  minor_damage_qty INTEGER NOT NULL DEFAULT 0 CHECK (minor_damage_qty >= 0),
  major_damage_qty INTEGER NOT NULL DEFAULT 0 CHECK (major_damage_qty >= 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.office_inventory_items ENABLE ROW LEVEL SECURITY;

-- 5. Ruang LAB TIPA (tercatat sebagai "Lap TIPA" di berkas inventaris)
INSERT INTO public.rooms (code, name, building_id, floor, category, capacity, pic_name, status)
SELECT 'LAB TIPA', 'Laboratorium TIPA', b.id, 1, 'Laboratorium', 30, 'Kaprodi TIPA', 'Tersedia'
FROM public.buildings b
WHERE b.code = 'C'
ON CONFLICT (code) DO NOTHING;
