import type { MetadataRoute } from "next";

// Dibaca juga oleh pembungkus Android (TWA); nama & warna harus sama dengan wrappers/android-twa/twa-manifest.json.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "FTK UIMSYA",
    short_name: "FTK UIMSYA",
    description:
      "Sistem Administrasi & Sarana Prasarana Fakultas Tarbiyah dan Keguruan UIMSYA",
    lang: "id",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F8FAFC",
    theme_color: "#1E3A5F",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
