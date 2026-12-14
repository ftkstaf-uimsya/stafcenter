/**
 * Menyelaraskan pilihan multi dengan opsi yang tersedia (misal setelah prodi diganti).
 * `null` berarti pengguna belum memilih apa pun, sehingga dipakai opsi pertama;
 * daftar kosong berarti sengaja dikosongkan dan dibiarkan kosong.
 */
export function reconcileSelection(selected: string[] | null, available: string[]): string[] {
  if (selected === null) return available.slice(0, 1);
  const valid = selected.filter((id) => available.includes(id));
  if (valid.length === selected.length) return selected;
  return valid.length > 0 ? valid : available.slice(0, 1);
}
