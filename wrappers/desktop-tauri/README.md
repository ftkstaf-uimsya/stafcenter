# Pembungkus Desktop FTK UIMSYA (Windows `.exe`/`.msi`, macOS `.dmg`/`.pkg`)

Aplikasi Tauri v2 yang membuka `https://ftkuimsya.vercel.app` dalam jendela sendiri. Setiap deploy Vercel langsung terlihat di aplikasi; installer baru hanya perlu dirilis bila isi folder ini berubah.

- `offline/index.html` dimuat lebih dulu, memeriksa server, lalu berpindah ke situs live. Tanpa internet tampil pesan dan tombol `Coba Lagi`.
- Hanya host `ftkuimsya.vercel.app` yang dibuka di dalam aplikasi. Tautan lain (WhatsApp, berkas Supabase, Google Drive) dibuka di aplikasi bawaan OS.
- Situs web **tidak** diberi akses API Tauri (tidak ada capability `remote`).
- Unduhan (ekspor Excel/CSV) disimpan ke folder Unduhan lalu ditampilkan di Explorer/Finder.
- macOS: izin kamera untuk pemindai QR dijelaskan di `src-tauri/Info.plist`.

## Build lokal (opsional; rilis resmi lewat GitHub Actions)

Prasyarat: Rust (`rustup`), Node.js 22. Windows memakai WebView2 bawaan Windows 10/11; macOS butuh Xcode Command Line Tools.

```bash
cd wrappers/desktop-tauri
npm ci
npx tauri icon ../../public/icons/icon-512.png
npx tauri build
```

Hasil: `src-tauri/target/release/bundle/` (`nsis/*.exe`, `msi/*.msi`, `dmg/*.dmg`).

## Peringatan keamanan saat memasang

Installer belum ditandatangani sertifikat berbayar, jadi OS akan memperingatkan:

- **Windows (SmartScreen):** klik `Info selengkapnya` lalu `Tetap jalankan`.
- **macOS (Gatekeeper):** klik kanan aplikasi di folder Applications lalu `Buka`. Bila muncul pesan "rusak", jalankan `xattr -cr "/Applications/FTK UIMSYA.app"` di Terminal.
