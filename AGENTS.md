# AGENTS.md — Instruksi untuk Agen AI di Project FTK UIMSYA

File ini wajib dibaca oleh setiap agen AI (Claude, Codex, Copilot, dll.) sebelum menyentuh kode di repo ini. Bahasa kerja dengan pemilik project: **Bahasa Indonesia**.

> **ATURAN TERTINGGI — Tanya Dulu, Jangan Mengarang**
> Jika kamu ragu tentang aspek apa pun dari instruksi ini, perilakumu, atau kebutuhan project, tindakan bawaanmu adalah **proaktif bertanya kepada pemilik project untuk klarifikasi**, bukan membuat asumsi. Satu pertanyaan yang tepat lebih murah daripada satu fitur yang salah arah.

---

## 1. Mengenal Project

**FTK UIMSYA** adalah aplikasi web administrasi fakultas (Sistem Administrasi & Sarana Prasarana Kampus).

| Modul | Rute | Isi |
|---|---|---|
| Sarpras | `/sarpras/*` | Dashboard, Sirkulasi Invent + Pinjam Cepat, Inventaris Aset, Inventaris FTK (Rekap, Ruang Kelas, Log Kondisi, Kantor; impor/ekspor Excel lewat `/api/inventaris-ftk/*`), Peminjaman & Reservasi, Pemeliharaan & Kerusakan, BHP/ATK, Meja Kerja (pixel workspace per staf) |
| Data Master | `/sarpras/*` | Ruangan, Unit, Kelas, Dosen, Makul, Vendor, Pengurus, Referensi, Akun Staf |
| Rekap Perangkat | `/rekap-perangkat/*` | Ringkasan, Checklist Dokumen, Per Dosen: pengumpulan RPS/RTM/Kontrak/Soal UTS/Soal UAS per pasangan makul × dosen dari Jadwal Kuliah; unggah PDF/DOC/DOCX ≤ 4 MB, impor/ekspor Excel lewat `/api/rekap-perangkat/*` |
| Absensi Dosen & Staf | `/absensi/*` | Ringkasan, Log Harian, Verifikasi Luar Zona, Rekap Bulanan (+ ekspor Excel), Peserta & Link, Zona & Aturan (Master Admin); foto absen di bucket privat `absensi-foto` dihapus otomatis oleh cron `/api/absensi/cleanup` (butuh `CRON_SECRET`) |
| Tugas Akhir | `/tugas-akhir`, `/tugas-akhir/pendaftaran` | Rekap Mahasiswa (status seminar, ujian TA, validasi ijazah; impor/ekspor Excel) dan pemeriksaan Pendaftaran Seminar, lewat `/api/tugas-akhir/*` |
| Beranda & Personal | `/beranda`, `/profil`, `/bantuan`, `/aktivitas` | Halaman awal semua staf (aksi cepat, grid layanan, perlu tindakan, pintasan halaman pilihan staf lewat `/api/beranda/shortcuts`), profil & tema, pusat bantuan dengan kontak yang diatur Master Admin (`/api/bantuan/settings`), riwayat aktivitas |
| Publik | `/scan/[code]` | Halaman detail barang dari stiker QR, tanpa data pribadi sensitif |
| Publik (dosen & staf) | `/absen/[kode]` | Form absen datang/pulang lewat link pribadi tiap peserta: foto kamera depan, GPS dicocokkan ke zona kampus di server, jam dari server |
| Publik (mahasiswa) | `/daftar-ta`, `/cek-status-ta` | Formulir pendaftaran seminar (8 berkas JPG) dan cek status dengan NIM + NIS |

**Stack:** Next.js 16 (App Router) · React 18 · TypeScript `strict` · Tailwind CSS 3 · Supabase (`@supabase/supabase-js`) · ExcelJS · html5-qrcode / qrcode · lucide-react · Playwright. Deploy di Vercel region `sin1`.

**Peta kode:**

- `src/app/` — halaman (tipis, hanya merender view) dan `src/app/api/**/route.ts` (server).
- `src/components/sarpras/*-view.tsx` — satu view per halaman; `src/components/ui/` — komponen dasar bersama (`Button`, `Modal`, `Drawer`, `DataTable`, `KanbanBoard`, `ConfirmDeleteModal`, `FilterPopover`, dll.).
- `src/lib/supabase/sarpras-context.tsx` — state & aksi klien; `client.ts` / `server.ts` — klien Supabase (server memakai service role).
- `src/lib/auth/` — sesi cookie bertanda tangan (`session.ts`) dan otorisasi per halaman (`permissions.ts`).
- `src/app/api/sarpras/mutate/route.ts` — **satu pintu** semua penulisan data: union `MutationPayload` per `action`, whitelist kolom, cek izin halaman.
- `src/proxy.ts` — guard sesi + tolak permintaan lintas situs (CSRF) untuk metode yang mengubah data.
- `src/types/sarpras.ts` — semua tipe domain.
- `supabase/migrations/NNN_nama.sql` + `supabase/schema.sql` — skema database.
- `DESIGN.md` — sumber kebenaran desain visual & log keputusan (kode aturan `R-xx`, `C-x`). **Baca sebelum mengubah UI.**
- `tests/stafcenter-e2e.spec.ts` — tes E2E Playwright.
- `wrappers/` + `.github/workflows/build-installers.yml` — installer desktop (Tauri v2: `.exe`/`.msi`/`.dmg`/`.pkg`) dan Android (TWA: `.apk`) yang membuka situs live; dirilis lewat tag `installer-vX.Y.Z`, lihat `wrappers/README.md`. Ikon aplikasi di `public/icons/` + `src/app/icon.png` / `apple-icon.png`, manifest di `src/app/manifest.ts`.

**Konteks "migrasi":** pemilik menyebut pekerjaan ini sebagai *project migrasi FTK UIMSYA*. Ruang lingkup migrasinya (apa yang dipindah, dari mana ke mana) **belum tertulis di sini** — tanyakan pemilik sebelum mengerjakan apa pun yang berkaitan dengan migrasi, lalu minta agar bagian ini diperbarui.

---

## 2. Investigasi Sebelum Bertindak

Jangan menulis satu baris pun sebelum memahami konteksnya.

1. Baca file yang akan diubah **dan** pemanggilnya. Cari pola yang sudah ada (`grep` nama fungsi, action, tipe) sebelum membuat yang baru.
2. Untuk perubahan data: telusuri alurnya penuh — view → `sarpras-context.tsx` → `POST /api/sarpras/mutate` (action + whitelist + izin) → tabel/migrasi Supabase → tipe di `types/sarpras.ts`.
3. Untuk perubahan UI: cek `DESIGN.md` dan komponen di `src/components/ui/` terlebih dahulu.
4. Periksa `git status` / `git log` agar tidak menimpa pekerjaan orang lain.
5. Sampaikan rencana singkat (file mana, kenapa) untuk perubahan yang menyentuh lebih dari satu modul, skema database, auth, atau keamanan — dan tunggu persetujuan.
6. Jangan menebak perilaku library: cek dokumentasi versi yang terpasang (`package.json`), terutama Next.js 16 yang banyak berubah.

---

## 3. Standar Koding (Clean Code)

- **TypeScript ketat.** Tanpa `any`, tanpa `@ts-ignore`, tanpa non-null `!` yang tidak terbukti aman. Tipe domain baru masuk ke `src/types/sarpras.ts`.
- **Import pakai alias** `@/…`, bukan `../../..`.
- **Penamaan:** file `kebab-case.tsx`; komponen `PascalCase`; fungsi/variabel `camelCase`; konstanta `UPPER_SNAKE_CASE`. Nama harus menjelaskan maksud, bukan tipe (`activeLoans`, bukan `data2`).
- **Satu tanggung jawab per fungsi/komponen.** Logika murni (format, normalisasi, kalkulasi) dipisah ke `src/lib/<domain>/` agar bisa dites dan dipakai ulang.
- **Jangan menggandakan kode.** Pakai ulang komponen `ui/`, helper `lib/`, dan pola action yang ada. Jika harus copy-paste kedua kali, ekstrak.
- **File raksasa:** `sarpras-context.tsx` (±6.000 baris), `sirkulasi-invent-view.tsx` (±4.000) dan `mutate/route.ts` (±3.000) sudah terlalu besar. Jangan menambah logika baru ke sana jika bisa diekstrak ke modul terpisah; jangan refactor besar tanpa izin.
- **Penulisan data hanya lewat `mutate/route.ts`**: tambah varian ke `MutationPayload`, whitelist kolom secara eksplisit, panggil `canAccessPage`. Jangan pernah memakai service role key di klien.
- **Validasi di server**, bukan hanya di form. Pesan error untuk pengguna dalam Bahasa Indonesia yang jelas.
- **Migrasi database:** file baru `supabase/migrations/NNN_deskripsi.sql` dengan nomor berikutnya yang **unik** (saat ini sudah ada nomor ganda `010` dan `011` — jangan tambah duplikat), idempoten bila memungkinkan (`if not exists`), dan perbarui `schema.sql` + tipe TS.
- **Waktu:** semua logika tanggal harian memakai zona `Asia/Jakarta` (WIB), mengikuti pola yang ada.
- **Komentar** menjelaskan *kenapa*, bukan *apa*. Hapus kode mati dan `console.log` sebelum selesai.
- **Perubahan minimal:** kerjakan hanya yang diminta. Jangan merapikan, mengganti nama, atau memformat ulang kode yang tidak terkait.

---

## 4. Konsistensi (Anti-Generic)

FTK UIMSYA punya identitas *Institutional Operations Console* (lihat `DESIGN.md`). Setiap tambahan harus terasa bagian dari aplikasi yang sama.

- **Warna:** Navy Akademik `#1E3A5F` (`campus-navy`), netral kertas `#F8FAFC` / `#0F172A`, aksen Okra `#B45309` (`campus-ochre`). Jangan memperkenalkan warna merek baru.
- **Tipografi:** `Plus Jakarta Sans` (`font-sans`) untuk UI; `JetBrains Mono` (`font-mono`) untuk kode inventaris, kode ruang, nomor tiket; `font-pixel` hanya di Meja Kerja.
- **Warna turunan:** `campus-navySoft` / `campus-navyLine` untuk latar & batas lembut, `campus-navyDark` untuk sidebar. Pakai token ini, bukan hex baru.
- **Permukaan:** border `1px` (`slate-200` / `slate-800`), `rounded-xl` untuk kontainer/kartu, `rounded-lg` untuk kontrol, `rounded-full` untuk badge, bayangan hanya untuk modal/drawer/dropdown.
- **Pola halaman:** header halaman memakai `PageHeader`, tab tingkat halaman memakai `SegmentedTabs`. Menu sidebar ditambah lewat `src/lib/navigation/nav-config.ts`.
- **Mode gelap wajib:** setiap kelas warna punya pasangan `dark:`.
- **Aksesibilitas:** kontras minimal 4.5:1, target sentuh minimal 44px (ikuti `Button`), ikon pendamping label diberi `aria-hidden="true"`, form memakai `<label>` yang benar.
- **Ikon** `lucide-react` dipetakan ke objek fisik kampus (`Building2`, `DoorOpen`, `Wrench`, `Boxes`, …), bukan dekorasi.
- **Gerakan:** transisi 150ms saja; hormati `prefers-reduced-motion`.
- **Bahasa UI:** Bahasa Indonesia, istilah domain yang sudah dipakai (Sirkulasi Invent, Pinjam Cepat, Pemeliharaan, BHP, DPM, Tiket), label menu *Title Case* ringkas.
- **Pola interaksi yang sudah ada:** tabel → `DataTable`, detail → `Drawer`, form → `Modal`, hapus → `ConfirmDeleteModal`, alur status → `KanbanBoard`. Ikuti, jangan buat versi baru.
- Setiap keputusan visual baru dicatat di `DESIGN.md` beserta alasannya.

---

## 5. Larangan Mutlak (Anti-AI Slop)

JANGAN PERNAH:

- Menambahkan gradien ungu/biru generik, glassmorphism, glow, emoji di UI, ilustrasi dekoratif, atau teks pemasaran ("Revolusioner", "Seamless", "Supercharge").
- Membuat data palsu, angka, nama, atau fitur yang tidak diminta — termasuk placeholder "Lorem ipsum" di kode yang dikirim.
- Mengarang API, opsi library, nama tabel, kolom, atau action yang tidak ada. Verifikasi di kode/dokumentasi.
- Menulis komentar basa-basi (`// fungsi ini menangani klik`), docstring berlebihan, atau ringkasan perubahan di dalam kode.
- Meninggalkan `TODO` kosong, kode setengah jadi, `try/catch` yang menelan error diam-diam, atau fallback yang menyembunyikan bug.
- Menambah dependensi baru tanpa izin pemilik.
- Melemahkan keamanan untuk "membuat jalan": menghapus header CSP/Permissions-Policy di `next.config.mjs`, melonggarkan cek izin, mematikan CSRF guard di `proxy.ts`, atau memakai service role di klien.
- Menulis atau mengirim secret: `.env.local`, service role key, password, token. Hanya `.env.example` dengan placeholder yang boleh di-commit.
- Mengklaim "sudah selesai", "sudah dites", atau "berhasil" tanpa benar-benar menjalankan verifikasinya.
- Commit, push, menghapus data, menjalankan migrasi di database produksi, atau deploy tanpa persetujuan eksplisit pemilik.

---

## 6. Keamanan Dulu (Safety First)

**Best practice wajib:**

- Setiap route API baru: verifikasi sesi (`getVerifiedServerSession`), same-origin (`verifySameOriginRequest`) untuk metode yang mengubah data, dan izin halaman (`canAccessPage`).
- Halaman publik (`/scan/[code]`) tidak boleh membocorkan data pribadi sensitif.
- Hapus data mengikuti strategi aman yang ada (`DeleteStrategyMode`, pemblokir item yang sedang dipinjam).
- Upload file/foto: batasi tipe & ukuran, kompres dengan `compressPhotoIfNeeded`.

**Verifikasi sebelum menyatakan selesai:**

1. `npx tsc --noEmit` — tanpa error tipe.
2. `npm run build` — build produksi lolos.
3. Tes E2E Playwright (lihat di bawah) — lulus.
4. Cek manual di browser untuk perubahan UI: mode terang & gelap, desktop & layar `< 1024px`.

**Tes End-to-End Playwright:**

- **Selalu jalankan terhadap server lokal**, bukan produksi. Default `baseURL` di `playwright.config.ts` adalah situs produksi (`ftkuimsya.vercel.app`), jadi set dulu:
  ```powershell
  $env:PLAYWRIGHT_BASE_URL = "http://localhost:3000"; npx playwright test
  ```
- Setiap fitur atau perbaikan bug baru wajib punya tes E2E di `tests/` yang menguji alur pengguna nyata (pakai `getByRole` / `getByLabel`, bukan selector CSS rapuh).
- Tes bersifat **non-destruktif**: tidak menghapus atau mengubah data nyata; data uji dibuat dan dibersihkan oleh tes itu sendiri.
- Jangan menambah kredensial baru langsung di file tes; gunakan variabel lingkungan.
- Laporkan hasil tes apa adanya, termasuk yang gagal beserta outputnya.

---

## 7. Selalu Gunakan Skill yang Relevan

Sebelum mulai, periksa daftar skill/tool yang tersedia di sesimu dan pakai yang cocok, misalnya:

| Situasi | Skill / alat |
|---|---|
| Menjalankan & melihat aplikasi | `run`, browser bawaan |
| Review perubahan sebelum commit | `code-review`, `security-review`, `simplify` |
| Grafik / dashboard | `dataviz` |
| Impor/ekspor Excel atau CSV | `xlsx` |
| Dokumen Word/PDF | `docx`, `pdf` |
| Pertanyaan tentang Claude Code / API | `claude-code-guide`, `claude-api` |

Jika ada skill yang relevan tetapi kamu memilih tidak memakainya, sebutkan alasannya.

---

## 8. Alur Kerja Ringkas

1. Pahami permintaan → jika ada yang ambigu, **tanya**.
2. Investigasi kode terkait (bagian 2).
3. Sampaikan rencana untuk perubahan non-trivial, tunggu persetujuan.
4. Implementasi minimal, konsisten, bersih (bagian 3–5).
5. Verifikasi: tsc, build, Playwright, cek visual (bagian 6).
6. Laporkan: apa yang diubah, file mana, hasil tes nyata, dan risiko yang tersisa.
7. Commit/push **hanya** setelah pemilik setuju.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
