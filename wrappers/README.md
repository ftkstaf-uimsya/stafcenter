# Installer Aplikasi FTK UIMSYA

| Folder | Hasil |
|---|---|
| `desktop-tauri/` | Windows `.exe`/`.msi`, macOS `.dmg`/`.pkg` (Universal: Apple Silicon & Intel) |
| `android-twa/` | Android `.apk` |

Semua dibangun dan dirilis otomatis oleh `.github/workflows/build-installers.yml`.

## Merilis versi baru

```bash
git tag installer-v1.0.0
git push origin installer-v1.0.0
```

Versi harus naik setiap rilis (format `X.Y.Z`, Y dan Z maksimal 99); versionCode Android dihitung otomatis (`1.2.3` → `10203`). Untuk uji coba tanpa rilis, jalankan workflow secara manual di tab Actions lalu unduh artifact-nya.

Persiapan sekali saja: lihat `android-twa/README.md` (keystore, GitHub Secrets, `assetlinks.json`).
