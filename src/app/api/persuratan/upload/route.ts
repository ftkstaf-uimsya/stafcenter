import { NextRequest, NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/auth/session";
import { matchesFileSignature } from "@/lib/media/file-signature";
import {
  errorResponseBody,
  PERSURATAN_BUCKET,
  PersuratanError,
  requirePage,
  requirePersuratanContext,
  sha256Hex,
} from "@/lib/persuratan/server";

export const dynamic = "force-dynamic";

const UPLOAD_RULES = {
  surat: {
    pageKey: "persuratan-keluar",
    maxBytes: 5 * 1024 * 1024,
    mimeTypes: ["application/pdf"],
    tooLarge: "Ukuran PDF surat maksimal 5 MB.",
    wrongType: "Surat unggahan wajib berupa file PDF (ekspor dari Word).",
  },
  kop: {
    pageKey: "persuratan-template",
    maxBytes: 2 * 1024 * 1024,
    mimeTypes: ["image/png", "image/jpeg"],
    tooLarge: "Ukuran gambar kop maksimal 2 MB.",
    wrongType: "Gambar kop wajib berupa PNG atau JPG.",
  },
} as const;

type UploadPurpose = keyof typeof UPLOAD_RULES;

const EXTENSION_BY_MIME: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
};

export async function POST(request: NextRequest) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.error }, { status: 403 });
  }

  try {
    const { session, supabase } = await requirePersuratanContext();
    const formData = await request.formData();
    const purposeRaw = String(formData.get("purpose") || "");
    const file = formData.get("file");

    if (purposeRaw !== "surat" && purposeRaw !== "kop") {
      throw new PersuratanError("Tujuan unggahan tidak dikenal.", 400);
    }
    const purpose: UploadPurpose = purposeRaw;
    const rule = UPLOAD_RULES[purpose];
    requirePage(session, rule.pageKey);

    if (!(file instanceof File) || file.size === 0) {
      throw new PersuratanError("Berkas belum dipilih.", 400);
    }
    if (file.size > rule.maxBytes) {
      throw new PersuratanError(rule.tooLarge, 400);
    }
    const mimeType = file.type.toLowerCase();
    if (!(rule.mimeTypes as readonly string[]).includes(mimeType)) {
      throw new PersuratanError(rule.wrongType, 400);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!matchesFileSignature(buffer, mimeType)) {
      throw new PersuratanError("Isi berkas tidak cocok dengan jenis filenya.", 400);
    }

    const path = `${purpose}/${crypto.randomUUID()}.${EXTENSION_BY_MIME[mimeType]}`;
    const { error } = await supabase.storage
      .from(PERSURATAN_BUCKET)
      .upload(path, buffer, { contentType: mimeType, upsert: false });
    if (error) {
      throw new PersuratanError(
        `Gagal mengunggah berkas: ${error.message}. Pastikan migrasi 014_persuratan.sql sudah dijalankan (bucket persuratan-files).`,
        500
      );
    }

    return NextResponse.json(
      {
        path,
        name: file.name.slice(0, 240),
        mime: mimeType,
        sha256: sha256Hex(buffer),
      },
      { status: 201 }
    );
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
