# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: stafcenter-e2e.spec.ts >> StafCenter E2E Verification (Non-Destructive) >> 6. Sirkulasi Invent: Kartu Board Ringkas, Hapus Massal Katalog, Riwayat & Rekap, Auto Pola A, Scan & Kamera Live
- Location: tests\stafcenter-e2e.spec.ts:108:3

# Error details

```
Test timeout of 45000ms exceeded.
```

# Page snapshot

```yaml
- generic [ref=e1]:
  - generic [ref=e2]:
    - link "Lewati ke konten utama" [ref=e3] [cursor=pointer]:
      - /url: "#main-workspace"
    - generic [ref=e4]:
      - banner [ref=e5]:
        - link "STAFCENTER Administrasi & Sarana Prasarana Kampus" [ref=e6] [cursor=pointer]:
          - /url: /login
          - generic [ref=e12]:
            - generic [ref=e13]: STAFCENTER
            - generic [ref=e14]: Administrasi & Sarana Prasarana Kampus
        - button "Aktifkan tema gelap" [ref=e15] [cursor=pointer]:
          - generic [ref=e18]: Gelap
      - main [ref=e19]:
        - generic [ref=e21]:
          - generic [ref=e22]:
            - paragraph [ref=e23]:
              - generic [ref=e27]: AUTENTIKASI OPERATOR BIRO SARPRAS
            - heading "Masuk Akun StafCenter" [level=1] [ref=e28]
            - paragraph [ref=e29]: Gunakan username dan kata sandi akun staf resmi yang dikelola oleh Master Admin untuk mengakses modul operasional Sarana Prasarana.
          - alert [ref=e30]:
            - text: Konfigurasi
            - code [ref=e31]: NEXT_PUBLIC_SUPABASE_URL
            - text: dan
            - code [ref=e32]: NEXT_PUBLIC_SUPABASE_ANON_KEY
            - text: belum tersedia.
          - generic [ref=e33]:
            - generic [ref=e34]:
              - generic [ref=e35]: Username *
              - textbox "Username *" [ref=e36]:
                - /placeholder: "Contoh: staf"
                - text: staf
            - generic [ref=e37]:
              - generic [ref=e38]: Kata Sandi *
              - textbox "Kata Sandi *" [active] [ref=e39]:
                - /placeholder: Masukkan kata sandi akun
                - text: st@feftek@
            - generic [ref=e40]:
              - button "Masuk ke StafCenter" [disabled]
  - button "Open Next.js Dev Tools" [ref=e46] [cursor=pointer]
  - alert [ref=e50]
```