const TOKEN_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const TOKEN_PATTERN = /^SRT-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;
const VERIFY_PATH = "/verifikasi-surat/";

// Alfabet tanpa huruf/angka yang mirip (0/O, 1/I) agar token bisa diketik ulang dari kertas.
export function generateVerificationToken(): string {
  const bytes = new Uint8Array(12);
  globalThis.crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => TOKEN_ALPHABET[b % TOKEN_ALPHABET.length]);
  return `SRT-${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}-${chars.slice(8, 12).join("")}`;
}

export function isVerificationToken(value: string): boolean {
  return TOKEN_PATTERN.test(value.trim().toUpperCase());
}

export function buildVerificationUrl(token: string, origin: string): string {
  return `${origin.replace(/\/+$/, "")}${VERIFY_PATH}${encodeURIComponent(token)}`;
}

export type ScanLookup =
  | { kind: "token"; value: string }
  | { kind: "nomor"; value: string };

// Hasil scanner bisa berupa URL verifikasi penuh, token mentah, atau nomor surat/agenda yang diketik.
export function parseScanInput(raw: string): ScanLookup | null {
  const clean = raw.trim();
  if (!clean) return null;

  const pathIndex = clean.indexOf(VERIFY_PATH);
  if (pathIndex >= 0) {
    const tail = clean.slice(pathIndex + VERIFY_PATH.length).split(/[/?#]/)[0];
    let decoded = tail;
    try {
      decoded = decodeURIComponent(tail);
    } catch {
      return null;
    }
    return isVerificationToken(decoded)
      ? { kind: "token", value: decoded.toUpperCase() }
      : null;
  }

  if (isVerificationToken(clean)) {
    return { kind: "token", value: clean.toUpperCase() };
  }
  return { kind: "nomor", value: clean };
}

export interface CanonicalSuratPayload {
  nomor_surat: string;
  tanggal_surat: string;
  perihal: string;
  tujuan: string;
  signer_name: string;
  signer_position: string;
  content: string;
}

// Urutan kunci tetap agar hash bisa dihitung ulang persis sama saat audit integritas.
export function buildCanonicalSuratString(payload: CanonicalSuratPayload): string {
  return JSON.stringify([
    payload.nomor_surat.trim(),
    payload.tanggal_surat.trim(),
    payload.perihal.trim(),
    payload.tujuan.trim(),
    payload.signer_name.trim(),
    payload.signer_position.trim(),
    payload.content,
  ]);
}

// Audit di browser hanya untuk surat yang ditulis di aplikasi; surat PDF di-hash dari berkas yang tidak diunduh di sini.
export async function verifyInAppSuratHash(surat: {
  nomor_surat: string;
  tanggal_surat: string;
  perihal: string;
  tujuan: string;
  signer_name: string | null;
  signer_position: string | null;
  content_body: string;
  document_hash: string;
}): Promise<boolean> {
  const canonical = buildCanonicalSuratString({
    nomor_surat: surat.nomor_surat,
    tanggal_surat: surat.tanggal_surat,
    perihal: surat.perihal,
    tujuan: surat.tujuan,
    signer_name: surat.signer_name ?? "",
    signer_position: surat.signer_position ?? "",
    content: surat.content_body,
  });
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return hex === surat.document_hash;
}
