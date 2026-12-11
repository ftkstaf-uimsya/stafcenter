import type { HelpSettings } from "@/types/sarpras";

export const HELP_SETTINGS_COLUMNS =
  "contact_whatsapp, contact_phone, contact_email, office_hours";

const PHONE_PATTERN = /^\+?[0-9][0-9 ().-]*$/;
const WHATSAPP_PATTERN = /^(\+?62|0)8[0-9 .-]*$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type ParseResult =
  | { ok: true; data: HelpSettings }
  | { ok: false; error: string };

const asText = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";

function isPhoneLike(value: string, pattern: RegExp, minDigits: number): boolean {
  const digits = value.replace(/\D/g, "").length;
  return (
    pattern.test(value) &&
    value.length <= 30 &&
    digits >= minDigits &&
    digits <= 15
  );
}

/** Hanya kolom yang disebut di sini yang bisa disimpan. Isian kosong berarti kontak itu disembunyikan. */
export function parseHelpSettings(raw: object): ParseResult {
  const input = raw as Record<string, unknown>;
  const data: HelpSettings = {
    contact_whatsapp: asText(input.contact_whatsapp),
    contact_phone: asText(input.contact_phone),
    contact_email: asText(input.contact_email),
    office_hours: asText(input.office_hours),
  };

  if (
    data.contact_whatsapp &&
    !isPhoneLike(data.contact_whatsapp, WHATSAPP_PATTERN, 10)
  ) {
    return {
      ok: false,
      error: "Nomor WhatsApp tidak valid. Contoh: 0812-3456-7890.",
    };
  }
  if (data.contact_phone && !isPhoneLike(data.contact_phone, PHONE_PATTERN, 6)) {
    return {
      ok: false,
      error: "Nomor telepon tidak valid. Contoh: 0333-123456.",
    };
  }
  if (
    data.contact_email &&
    (data.contact_email.length > 120 || !EMAIL_PATTERN.test(data.contact_email))
  ) {
    return {
      ok: false,
      error: "Alamat email tidak valid. Contoh: nama@domain.ac.id.",
    };
  }
  if (data.office_hours.length > 120) {
    return { ok: false, error: "Jam layanan maksimal 120 karakter." };
  }
  return { ok: true, data };
}
