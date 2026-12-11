# Membuat keystore penandatangan APK FTK UIMSYA. Jalankan SEKALI di komputer pemilik, di luar folder repo.
# Keystore atau password hilang = APK tidak bisa di-update lagi; simpan cadangan folder keluaran di dua tempat aman.
param(
  [string]$OutDir = "$HOME\.ftkuimsya-signing",
  [string]$Alias = "ftkuimsya"
)

$ErrorActionPreference = "Stop"
$keystore = Join-Path $OutDir "ftkuimsya-twa.keystore"
$passwordFile = Join-Path $OutDir "ftkuimsya-twa.password.txt"
$base64File = Join-Path $OutDir "ftkuimsya-twa.keystore.base64.txt"

if (Test-Path $keystore) {
  throw "Keystore sudah ada di $keystore. Jangan membuat ulang; pakai yang sudah ada."
}

# Hanya huruf & angka: apksigner di Bubblewrap dijalankan lewat shell, karakter khusus merusak perintahnya.
$charset = [char[]]'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
$bytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$password = -join ($bytes | ForEach-Object { $charset[$_ % $charset.Length] })

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
keytool -genkeypair `
  -keystore $keystore `
  -storetype PKCS12 `
  -alias $Alias `
  -keyalg RSA -keysize 2048 -validity 10000 `
  -storepass $password -keypass $password `
  -dname "CN=FTK UIMSYA, O=Universitas KH. Mukhtar Syafaat, C=ID"
if ($LASTEXITCODE -ne 0) { throw "keytool gagal membuat keystore." }

Set-Content -NoNewline -Path $passwordFile -Value $password
[Convert]::ToBase64String([IO.File]::ReadAllBytes($keystore)) | Set-Content -NoNewline $base64File

Write-Host ""
Write-Host "Keystore : $keystore"
Write-Host "Password : $passwordFile  (secret ANDROID_KEYSTORE_PASSWORD dan ANDROID_KEY_PASSWORD)"
Write-Host "Base64   : $base64File  (secret ANDROID_KEYSTORE_BASE64, hapus berkas ini setelah secret terisi)"
Write-Host "Alias    : $Alias  (secret ANDROID_KEY_ALIAS)"
Write-Host ""
Write-Host "SHA-256 untuk public/.well-known/assetlinks.json:"
keytool -list -v -keystore $keystore -alias $Alias -storepass $password | Select-String "SHA256:"
