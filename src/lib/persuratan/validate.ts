import { PersuratanError } from "@/lib/persuratan/server";
import { parseIsoDate } from "@/lib/persuratan/numbering";
import type { QrPosition } from "@/types/persuratan";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Input = Record<string, unknown>;

export function asInput(value: unknown): Input {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new PersuratanError("Format data yang dikirim tidak valid.", 400);
  }
  return value as Input;
}

export function readText(
  input: Input,
  key: string,
  options: { label: string; max: number; required?: boolean }
): string {
  const raw = input[key];
  if (raw !== undefined && raw !== null && typeof raw !== "string") {
    throw new PersuratanError(`${options.label} harus berupa teks.`, 400);
  }
  const value = (raw ?? "").trim();
  if (options.required && !value) {
    throw new PersuratanError(`${options.label} wajib diisi.`, 400);
  }
  if (value.length > options.max) {
    throw new PersuratanError(`${options.label} maksimal ${options.max} karakter.`, 400);
  }
  return value;
}

export function readLongText(input: Input, key: string, label: string, max = 50000): string {
  const raw = input[key];
  if (raw !== undefined && raw !== null && typeof raw !== "string") {
    throw new PersuratanError(`${label} harus berupa teks.`, 400);
  }
  const value = raw ?? "";
  if (value.length > max) {
    throw new PersuratanError(`${label} terlalu panjang (maksimal ${max} karakter).`, 400);
  }
  return value;
}

export function readUuid(input: Input, key: string, label: string): string {
  const value = input[key];
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
    throw new PersuratanError(`${label} wajib dipilih.`, 400);
  }
  return value;
}

export function readOptionalUuid(input: Input, key: string, label: string): string | null {
  const value = input[key];
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
    throw new PersuratanError(`${label} tidak valid.`, 400);
  }
  return value;
}

export function assertUuid(value: unknown, label: string): string {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
    throw new PersuratanError(`${label} tidak valid.`, 400);
  }
  return value;
}

export function readDate(input: Input, key: string, label: string): string {
  const value = input[key];
  if (typeof value !== "string" || !parseIsoDate(value)) {
    throw new PersuratanError(`${label} wajib diisi dengan format tanggal yang benar.`, 400);
  }
  return value;
}

export function readEnum<T extends string>(
  input: Input,
  key: string,
  allowed: readonly T[],
  label: string
): T {
  const value = input[key];
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
    throw new PersuratanError(`${label} tidak valid.`, 400);
  }
  return value as T;
}

export function readBoolean(input: Input, key: string, fallback: boolean): boolean {
  const value = input[key];
  return typeof value === "boolean" ? value : fallback;
}

export function readInt(input: Input, key: string, label: string, min: number, max: number): number {
  const value = input[key];
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw new PersuratanError(`${label} harus bilangan bulat ${min}–${max}.`, 400);
  }
  return value;
}

export function readQrPosition(input: Input, key: string): QrPosition {
  const raw = asInput(input[key] ?? {});
  const num = (field: string, min: number, max: number, fallback: number) => {
    const value = raw[field];
    if (value === undefined) return fallback;
    if (typeof value !== "number" || Number.isNaN(value) || value < min || value > max) {
      throw new PersuratanError("Posisi QR tidak valid.", 400);
    }
    return value;
  };
  return {
    page: Math.round(num("page", 1, 200, 1)),
    x_percent: num("x_percent", 0, 100, 70),
    y_percent: num("y_percent", 0, 100, 80),
    size_mm: num("size_mm", 15, 50, 28),
  };
}

export function readIdList(value: unknown, label: string, max = 500): string[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new PersuratanError(`Pilih minimal satu ${label}.`, 400);
  }
  if (value.length > max) {
    throw new PersuratanError(`Maksimal ${max} ${label} sekali proses.`, 400);
  }
  return Array.from(new Set(value.map((id) => assertUuid(id, label))));
}
