# Pembungkus Android FTK UIMSYA (`.apk`)

APK berbasis Trusted Web Activity (Chrome) untuk `https://ftkuimsya.vercel.app`, dibangun oleh `@bubblewrap/core` di GitHub Actions. Aplikasi selalu memuat versi web terbaru; APK baru hanya perlu dirilis bila isi folder ini atau ikon berubah.

Package ID `app.vercel.ftkuimsya` **permanen**: mengubahnya berarti aplikasi baru yang harus dipasang ulang oleh semua pengguna.

## 1. Buat keystore (sekali saja, oleh pemilik)

Jalankan di PowerShell, di luar folder repo:

```powershell
powershell -ExecutionPolicy Bypass -File wrappers/android-twa/generate-keystore.ps1
```

Skrip membuat password acak 32 karakter (huruf dan angka saja, karena karakter khusus merusak perintah penandatanganan) dan menyimpannya di `ftkuimsya-twa.password.txt`. Cadangkan folder `~\.ftkuimsya-signing` (keystore + password) di dua tempat aman. Keystore atau password hilang = APK tidak bisa di-update lagi.

## 2. Isi GitHub Secrets

Repo `Settings › Secrets and variables › Actions › New repository secret`:

| Secret | Isi |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | isi berkas `ftkuimsya-twa.keystore.base64.txt` (hapus berkas itu setelahnya) |
| `ANDROID_KEYSTORE_PASSWORD` | isi `ftkuimsya-twa.password.txt` |
| `ANDROID_KEY_ALIAS` | `ftkuimsya` |
| `ANDROID_KEY_PASSWORD` | isi `ftkuimsya-twa.password.txt` (sama) |

Workflow gagal dengan pesan jelas bila salah satu secret kosong; tidak ada keystore cadangan.

## 3. Pasang sidik jari di situs

Salin baris `SHA256` dari keluaran skrip ke `public/.well-known/assetlinks.json`:

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "app.vercel.ftkuimsya",
      "sha256_cert_fingerprints": ["AA:BB:..."]
    }
  }
]
```

Deploy ke Vercel. Tanpa ini APK tetap jalan, tetapi bar URL Chrome tampil di atas; workflow memberi peringatan bila sidik jari belum cocok.

## Catatan

- Ikon APK diunduh dari `https://ftkuimsya.vercel.app/icons/*` saat build, jadi perubahan ikon harus sudah ter-deploy sebelum rilis.
- Kamera (pemindai QR), unduhan, dan cetak ditangani Chrome di HP.
