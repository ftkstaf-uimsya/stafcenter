/**
 * Membuka dialog cetak browser (pengguna memilih "Simpan sebagai PDF").
 * Kelas body mengaktifkan aturan @media print khusus; judul dokumen dipakai browser sebagai nama berkas PDF.
 */
export function printWithBodyClass(bodyClass: string, documentTitle: string): void {
  const previousTitle = document.title;
  const cleanup = () => {
    document.body.classList.remove(bodyClass);
    document.title = previousTitle;
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  document.body.classList.add(bodyClass);
  document.title = documentTitle;
  window.print();
}
