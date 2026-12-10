export const PAGE_BREAK_MARKER = "---HALAMAN_BARU---";

const VARIABLE_PATTERN = /\{\{\s*([A-Z0-9_]+)\s*\}\}/g;

// Header kolom Excel ("TANGGAL PENELITIAN") dipetakan ke nama variabel template ("TANGGAL_PENELITIAN").
export function normalizeVariableName(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function extractTemplateVariables(templateBody: string): string[] {
  const found = new Set<string>();
  for (const match of templateBody.matchAll(VARIABLE_PATTERN)) {
    found.add(match[1]);
  }
  return Array.from(found);
}

export function applyTemplateVariables(
  templateBody: string,
  values: Record<string, string>
): string {
  return templateBody.replace(VARIABLE_PATTERN, (whole, name: string) => {
    const value = values[name];
    return value === undefined || value.trim() === "" ? whole : value.trim();
  });
}

export function findMissingVariables(
  templateBody: string,
  values: Record<string, string>
): string[] {
  return extractTemplateVariables(templateBody).filter(
    (name) => !values[name] || values[name].trim() === ""
  );
}

export function splitSuratPages(contentBody: string): string[] {
  const pages = contentBody
    .split(PAGE_BREAK_MARKER)
    .map((page) => page.replace(/^\n+|\n+$/g, ""));
  return pages.length > 0 ? pages : [""];
}
