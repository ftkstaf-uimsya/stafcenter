use std::{collections::HashMap, path::PathBuf, sync::Mutex};

use tauri::{webview::DownloadEvent, Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

const APP_HOST: &str = "ftkuimsya.vercel.app";

// Halaman lokal (offline/index.html) memeriksa koneksi lalu berpindah ke situs live;
// skema tauri:// (macOS) dan http(s)://tauri.localhost (Windows) adalah halaman lokal itu sendiri.
fn is_app_url(url: &Url) -> bool {
    match url.scheme() {
        "tauri" | "about" | "blob" | "data" => true,
        "http" | "https" => matches!(url.host_str(), Some(APP_HOST) | Some("tauri.localhost")),
        _ => false,
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let nav_handle = app.handle().clone();
            let download_handle = app.handle().clone();
            // macOS tidak melaporkan lokasi berkas saat unduhan selesai, jadi tujuan dicatat saat diminta.
            let pending_downloads: Mutex<HashMap<String, PathBuf>> = Mutex::new(HashMap::new());

            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("FTK UIMSYA")
                .inner_size(1280.0, 820.0)
                .min_inner_size(800.0, 600.0)
                .on_navigation(move |url| {
                    if is_app_url(url) {
                        return true;
                    }
                    // Tautan luar (WhatsApp, berkas Supabase, Google Drive) dibuka di aplikasi bawaan OS.
                    if let Err(error) = nav_handle.opener().open_url(url.as_str(), None::<&str>) {
                        eprintln!("Gagal membuka tautan luar {url}: {error}");
                    }
                    false
                })
                // Tanpa handler ini WKWebView (macOS) menolak semua unduhan, termasuk ekspor Excel/CSV.
                .on_download(move |_webview, event| {
                    match event {
                        DownloadEvent::Requested { url, destination } => {
                            if let Ok(mut pending) = pending_downloads.lock() {
                                pending.insert(url.to_string(), destination.clone());
                            }
                        }
                        DownloadEvent::Finished { url, path, success } => {
                            let recorded = pending_downloads
                                .lock()
                                .ok()
                                .and_then(|mut pending| pending.remove(url.as_str()));
                            if let (true, Some(file)) = (success, path.or(recorded)) {
                                if let Err(error) = download_handle.opener().reveal_item_in_dir(&file) {
                                    eprintln!("Gagal menampilkan berkas unduhan {}: {error}", file.display());
                                }
                            }
                        }
                        _ => {}
                    }
                    true
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Gagal menjalankan aplikasi desktop FTK UIMSYA");
}
